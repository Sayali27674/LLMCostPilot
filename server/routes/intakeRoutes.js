import { Router } from "express";
import { z } from "zod";
import {
  callIntakeModel,
  extractionResponseSchema,
  normalizeExtraction,
  parseJsonResponse,
} from "../src/services/workloadIntakeService.js";

const router = Router();
const rateWindows = new Map();
const dailyCost = new Map();

const intakeRequestSchema = z.object({
  description: z.string()
    .trim()
    .min(20, "Describe the workloads in at least 20 characters.")
    .max(4000, "Description cannot exceed 4,000 characters."),
});

function ipKey(request) {
  return request.ip || request.socket?.remoteAddress || "unknown";
}

function rateLimit(request) {
  const key = ipKey(request);
  const now = Date.now();
  const window = rateWindows.get(key);
  if (!window || now - window.startedAt >= 60_000) {
    rateWindows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (window.count >= 5) return false;
  window.count += 1;
  return true;
}

function dailyKey() {
  return new Date().toISOString().slice(0, 10);
}

function estimatedCallCost() {
  const configured = Number(process.env.LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD);
  return Number.isFinite(configured) && configured >= 0
    ? configured
    : 0.01;
}

router.post("/parse", async (request, response) => {
  const validation = intakeRequestSchema.safeParse(request.body);
  if (!validation.success) {
    return response.status(400).json({
      success: false,
      message: "Please check the workload description.",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  if (!rateLimit(request)) {
    return response.status(429).json({
      success: false,
      code: "INTAKE_RATE_LIMITED",
      message: "Too many workload analyses in one minute. Please wait or enter the workload manually.",
      manualFallback: true,
    });
  }

  const key = dailyKey();
  const spent = dailyCost.get(key) || 0;
  const callCost = estimatedCallCost();
  if (spent + callCost > 5) {
    return response.status(429).json({
      success: false,
      code: "DAILY_INTAKE_LIMIT",
      message: "Today's AI workload analysis limit was reached. Enter the workload manually instead.",
      manualFallback: true,
    });
  }

  const reserveProviderAttempt = () => {
    const currentSpend = dailyCost.get(key) || 0;
    if (currentSpend + callCost > 5) {
      const error = new Error("The estimated daily AI spending limit was reached.");
      error.code = "DAILY_INTAKE_LIMIT";
      throw error;
    }
    // Reserve before each provider request so concurrent requests and retries stay within the estimate.
    dailyCost.set(key, currentSpend + callCost);
  };

  try {
    const providerResult = await callIntakeModel(validation.data.description, {
      onAttempt: reserveProviderAttempt,
    });
    const parsed = parseJsonResponse(providerResult.content);
    const extraction = extractionResponseSchema.safeParse(parsed);
    if (!extraction.success) {
      return response.status(422).json({
        success: false,
        code: "AI_INVALID_SCHEMA",
        message: "The AI returned incomplete or invalid workload fields.",
        errors: extraction.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
        manualFallback: true,
      });
    }

    return response.json({
      success: true,
      provider: "configured-server-provider",
      model: providerResult.model,
      workloads: normalizeExtraction(extraction.data),
      spendingGuard: {
        currency: "USD",
        estimatedDailySpend: dailyCost.get(key) || 0,
        dailyLimit: 5,
        isEstimated: true,
      },
    });
  } catch (error) {
    const code = error.code || "AI_PROVIDER_ERROR";
    const timeoutSeconds = Math.ceil((Number(process.env.LLM_INTAKE_TIMEOUT_MS) || 15000) / 1000);
    const status = {
      AI_NOT_CONFIGURED: 503,
      AI_TIMEOUT: 504,
      AI_RATE_LIMITED: 429,
      AI_QUOTA_EXCEEDED: 429,
      AI_INVALID_API_KEY: 502,
      AI_MODEL_ACCESS: 502,
      AI_CONNECTION_RESET: 502,
      AI_CONNECTION_ERROR: 502,
      DAILY_INTAKE_LIMIT: 429,
    }[code] || 502;
    if (code === "DAILY_INTAKE_LIMIT") {
      return response.status(status).json({
        success: false,
        code,
        message: "Today's estimated AI workload analysis limit was reached. Enter the workload manually instead.",
        manualFallback: true,
      });
    }
    console.warn("AI intake provider request failed", {
      code,
      providerStatus: error.diagnostic?.httpStatus ?? null,
      providerErrorCode: error.diagnostic?.errorCode ?? null,
      providerErrorType: error.diagnostic?.errorType ?? null,
      requestId: error.diagnostic?.requestId ?? null,
    });
    return response.status(status).json({
      success: false,
      code,
      message: {
        AI_NOT_CONFIGURED: "AI intake is not configured. Manual workload entry is available.",
        AI_RATE_LIMITED: "The AI provider is temporarily rate-limited. Use manual entry or retry later.",
        AI_QUOTA_EXCEEDED: "The AI provider account has insufficient quota or a billing restriction. Use manual entry or check the provider account.",
        AI_INVALID_API_KEY: "The AI provider rejected the configured API key. Use manual entry or check the server configuration.",
        AI_MODEL_ACCESS: "The configured AI model is unavailable to this account. Use manual entry or check model access.",
        AI_TIMEOUT: `The AI provider did not respond before the ${timeoutSeconds}-second request timeout. Use manual entry or retry later.`,
        AI_CONNECTION_RESET: "The connection to the AI provider was reset. Use manual entry or retry later.",
        AI_CONNECTION_ERROR: "Could not connect to the AI provider. Use manual entry or check server networking.",
      }[code] || "The AI provider could not process this request. Use manual entry.",
      providerDiagnostic: error.diagnostic || null,
      manualFallback: true,
    });
  }
});

export function resetIntakeProtectionForTests() {
  rateWindows.clear();
  dailyCost.clear();
}

export default router;
