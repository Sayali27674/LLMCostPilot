import { Router } from "express";
import { z } from "zod";
import {
  callIntakeModel,
  extractionResponseSchema,
  normalizeExtraction,
  parseJsonResponse,
} from "../src/services/workloadIntakeService.js";
import {
  markIntakeBudgetUnknown,
  reserveIntakeBudget,
  settleIntakeBudget,
} from "../src/services/intakeBudgetService.js";

const router = Router();
const rateWindows = new Map();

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

  const reservations = [];
  let provider = "groq";
  let model = process.env.LLM_INTAKE_MODEL || "openai/gpt-oss-120b";
  let requestDurationMs = null;
  let providerStatus = null;
  let usage = null;
  try {
    const providerResult = await callIntakeModel(validation.data.description, {
      onAttempt: async (configuration) => {
        provider = configuration.provider;
        model = configuration.model;
        const reservation = await reserveIntakeBudget(configuration);
        reservations.push(reservation);
        return reservation;
      },
    });
    provider = providerResult.provider;
    model = providerResult.model;
    requestDurationMs = providerResult.durationMs;
    providerStatus = providerResult.httpStatus;
    usage = providerResult.usage;

    for (const previousReservation of reservations.slice(0, -1)) {
      await markIntakeBudgetUnknown(previousReservation.id);
    }

    let budgetSummary;
    if (providerResult.usage && providerResult.reservationId) {
      budgetSummary = await settleIntakeBudget(providerResult.reservationId, providerResult.usage);
    } else if (providerResult.reservationId) {
      await markIntakeBudgetUnknown(providerResult.reservationId);
      budgetSummary = reservations[reservations.length - 1];
    } else {
      const error = new Error("The AI provider request did not have a budget reservation.");
      error.code = "BUDGET_UNAVAILABLE";
      throw error;
    }

    let parsed;
    try {
      parsed = parseJsonResponse(providerResult.content);
    } catch {
      const error = new Error("The AI provider returned invalid JSON.");
      error.code = "AI_INVALID_JSON";
      throw error;
    }
    const extraction = extractionResponseSchema.safeParse(parsed);
    if (!extraction.success) {
      console.warn("AI intake response rejected", {
        provider,
        model,
        requestStatus: "invalid_schema",
        httpStatus: providerStatus,
        errorCategory: "AI_INVALID_SCHEMA",
        durationMs: requestDurationMs,
        usage,
      });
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

    console.info("AI intake request completed", {
      provider,
      model,
      requestStatus: "success",
      httpStatus: providerStatus,
      durationMs: requestDurationMs,
      usage,
    });
    return response.json({
      success: true,
      provider,
      model,
      workloads: normalizeExtraction(extraction.data),
      spendingGuard: {
        currency: "USD",
        estimatedDailySpend: Number(budgetSummary?.spentUsd || 0) + Number(budgetSummary?.reservedUsd || 0),
        dailyLimit: 5,
        isEstimated: true,
      },
    });
  } catch (error) {
    let settledReservationId = null;
    if (error.usage && error.reservationId) {
      try {
        await settleIntakeBudget(error.reservationId, error.usage);
        settledReservationId = error.reservationId;
        usage = error.usage;
      } catch {
        console.error("AI intake usage could not be settled", {
          provider,
          model,
          errorCategory: "BUDGET_UNAVAILABLE",
        });
      }
    }
    for (const reservation of reservations.filter((entry) => entry.id !== settledReservationId)) {
      try {
        await markIntakeBudgetUnknown(reservation.id);
      } catch {
        console.error("AI intake budget reservation status could not be updated", {
          provider,
          model,
          errorCategory: "BUDGET_UNAVAILABLE",
        });
      }
    }
    const code = error.code || "AI_PROVIDER_ERROR";
    const timeoutSeconds = Math.ceil((Number(process.env.LLM_INTAKE_TIMEOUT_MS) || 15000) / 1000);
    const status = {
      AI_NOT_CONFIGURED: 503,
      AI_PROVIDER_CONFIG: 503,
      AI_BUDGET_REQUIRED: 503,
      AI_REQUEST_TOO_LARGE: 413,
      AI_TIMEOUT: 504,
      AI_RATE_LIMITED: 429,
      AI_QUOTA_EXCEEDED: 429,
      DAILY_INTAKE_LIMIT: 429,
      BUDGET_UNAVAILABLE: 503,
      AI_INVALID_API_KEY: 502,
      AI_MODEL_ACCESS: 502,
      AI_CONNECTION_RESET: 502,
      AI_CONNECTION_ERROR: 502,
      AI_INVALID_JSON: 502,
    }[code] || 502;
    console.warn("AI intake provider request failed", {
      provider,
      model,
      requestStatus: "failed",
      durationMs: error.diagnostic?.durationMs ?? requestDurationMs,
      code,
      httpStatus: error.diagnostic?.httpStatus ?? providerStatus,
      providerErrorCode: error.diagnostic?.errorCode ?? null,
      providerErrorType: error.diagnostic?.errorType ?? null,
      requestId: error.diagnostic?.requestId ?? null,
      usage,
    });
    return response.status(status).json({
      success: false,
      code,
      message: {
        AI_NOT_CONFIGURED: "AI intake is not configured. Manual workload entry is available.",
        AI_PROVIDER_CONFIG: "AI intake provider configuration is invalid. Use manual entry or check server configuration.",
        AI_BUDGET_REQUIRED: "AI intake is unavailable without the daily budget guard. Use manual entry.",
        AI_REQUEST_TOO_LARGE: "This description is too large for the AI intake budget. Use manual entry or shorten it.",
        DAILY_INTAKE_LIMIT: "Today's $5 AI workload analysis budget is exhausted. Enter the workload manually instead.",
        BUDGET_UNAVAILABLE: "AI intake is unavailable because its budget ledger could not be verified. Use manual entry.",
        AI_RATE_LIMITED: "The AI provider is temporarily rate-limited. Use manual entry or retry later.",
        AI_QUOTA_EXCEEDED: "The AI provider account has insufficient quota or a billing restriction. Use manual entry or check the provider account.",
        AI_INVALID_API_KEY: "The AI provider rejected the configured API key. Use manual entry or check the server configuration.",
        AI_MODEL_ACCESS: "The configured AI model is unavailable to this account. Use manual entry or check model access.",
        AI_TIMEOUT: `The AI provider did not respond before the ${timeoutSeconds}-second request timeout. Use manual entry or retry later.`,
        AI_CONNECTION_RESET: "The connection to the AI provider was reset. Use manual entry or retry later.",
        AI_CONNECTION_ERROR: "Could not connect to the AI provider. Use manual entry or check server networking.",
        AI_INVALID_JSON: "The AI provider returned invalid JSON. Use manual entry or try again.",
      }[code] || "The AI provider could not process this request. Use manual entry.",
      providerDiagnostic: error.diagnostic ? {
        httpStatus: error.diagnostic.httpStatus ?? null,
        errorCode: error.diagnostic.errorCode ?? null,
        errorType: error.diagnostic.errorType ?? null,
        requestId: error.diagnostic.requestId ?? null,
        durationMs: error.diagnostic.durationMs ?? null,
      } : null,
      manualFallback: true,
    });
  }
});

export function resetIntakeProtectionForTests() {
  rateWindows.clear();
}

export default router;
