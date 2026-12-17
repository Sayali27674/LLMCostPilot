import { z } from "zod";
import { MODEL_CATALOGUE, PROVIDERS } from "../data/modelCatalogue.js";

const metadataSchema = z.enum(["explicit", "inferred", "missing"]);
const nullableString = z.object({
  value: z.string().nullable(),
  source: metadataSchema,
});
const nullableNumber = z.object({
  value: z.number().int().nullable(),
  source: metadataSchema,
});
const nullablePercentage = z.object({
  value: z.number().min(0).max(100).nullable(),
  source: metadataSchema,
});

const extractedWorkloadSchema = z.object({
  provider: nullableString,
  model: nullableString,
  monthlyRequests: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 100_000_000),
  { message: "Monthly requests must be from 1 to 100 million." }),
  inputTokens: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 1_000_000),
  { message: "Input tokens must be from 1 to 1 million." }),
  outputTokens: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 1_000_000),
  { message: "Output tokens must be from 1 to 1 million." }),
  taskType: nullableString,
  quality: nullableString,
  repeatedPrefixPercentage: nullablePercentage,
  batchPercentage: nullablePercentage,
}).superRefine((workload, context) => {
  if (workload.provider.value && !PROVIDERS.includes(workload.provider.value)) {
    context.addIssue({ code: "custom", path: ["provider", "value"], message: "Unknown provider." });
  }
  if (workload.model.value) {
    const provider = workload.provider.value;
    const valid = provider
      ? MODEL_CATALOGUE.some((model) => model.provider === provider && model.modelId === workload.model.value)
      : false;
    if (!valid) {
      context.addIssue({ code: "custom", path: ["model", "value"], message: "Model is not valid for the selected provider." });
    }
  }
});

export const extractionResponseSchema = z.object({
  workloads: z.array(extractedWorkloadSchema).min(1).max(25),
});

export function normalizeExtraction(parsed) {
  return parsed.workloads.map((workload, index) => ({
    id: `extracted-${index + 1}`,
    provider: workload.provider.value,
    model: workload.model.value,
    monthlyRequests: workload.monthlyRequests.value,
    inputTokens: workload.inputTokens.value,
    outputTokens: workload.outputTokens.value,
    taskType: workload.taskType.value,
    quality: workload.quality.value,
    repeatedPrefixPercentage: workload.repeatedPrefixPercentage.value,
    batchPercentage: workload.batchPercentage.value,
    fieldSources: Object.fromEntries(
      Object.entries(workload).map(([field, metadata]) => [field, metadata.source]),
    ),
  }));
}

export function parseJsonResponse(content) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

function intakeError(code, message, diagnostic = {}) {
  const error = new Error(message);
  error.code = code;
  error.diagnostic = diagnostic;
  return error;
}

function providerErrorDetails(body) {
  const providerError = body?.error;
  const knownCodes = new Set([
    "invalid_api_key",
    "insufficient_quota",
    "rate_limit_exceeded",
    "model_not_found",
    "billing_hard_limit_reached",
    "account_deactivated",
    "organization_deactivated",
  ]);
  const knownTypes = new Set([
    "authentication_error",
    "invalid_request_error",
    "rate_limit_error",
    "insufficient_quota",
    "server_error",
  ]);
  const code = typeof providerError?.code === "string" ? providerError.code : "";
  const type = typeof providerError?.type === "string" ? providerError.type : "";
  return {
    code: knownCodes.has(code) ? code : null,
    type: knownTypes.has(type) ? type : null,
    message: typeof providerError?.message === "string" ? providerError.message.slice(0, 300) : null,
  };
}

function getRetryAfterMs(response) {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const retryAt = Date.parse(value);
  return Number.isFinite(retryAt) ? Math.max(0, retryAt - Date.now()) : null;
}

function isQuotaFailure(code, type) {
  const identity = `${code || ""} ${type || ""}`.toLowerCase();
  return /insufficient_quota|billing|quota_exceeded|hard_limit|monthly_limit/.test(identity);
}

async function waitForRetry(delayMs, signal) {
  if (delayMs <= 0) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("The AI workload analysis timed out.", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

export async function callIntakeModel(description, { onAttempt } = {}) {
  const apiKey = process.env.LLM_INTAKE_API_KEY;
  if (!apiKey) {
    throw intakeError("AI_NOT_CONFIGURED", "AI intake is not configured.");
  }

  const endpoint = process.env.LLM_INTAKE_API_URL || "https://api.openai.com/v1/chat/completions";
  const model = process.env.LLM_INTAKE_MODEL || "gpt-4.1-mini";
  const timeoutMs = Number(process.env.LLM_INTAKE_TIMEOUT_MS || 15000);
  const controller = new AbortController();
  const startedAt = Date.now();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let response;
      try {
        onAttempt?.();
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: `Extract only workload facts from the user description. Never calculate costs or invent facts. Use exact catalogue model IDs and these providers: ${PROVIDERS.join(", ")}. Use task values: Chat, Classification / Extraction, Summarization, Code Generation, RAG / Q&A, Agentic / Multi-step. Use quality values: Must stay frontier, Good enough is fine, Cheapest that works. Every field must be an object with value (number, string, or null) and source (explicit, inferred, or missing). Missing unknown fields must be null.`,
              },
              { role: "user", content: description },
            ],
          }),
          signal: controller.signal,
        });
      } catch (error) {
        if (error.name === "AbortError" || controller.signal.aborted) {
          throw intakeError("AI_TIMEOUT", "The AI workload analysis timed out.");
        }
        if (typeof error.code === "string") throw error;
        if (error.cause?.code === "ECONNRESET" || error.code === "ECONNRESET") {
          throw intakeError("AI_CONNECTION_RESET", "The connection to the AI provider was reset.");
        }
        throw intakeError("AI_CONNECTION_ERROR", "Could not connect to the AI provider.");
      }

      if (!response.ok) {
        let body = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        const providerError = providerErrorDetails(body);
        const diagnostic = {
          httpStatus: response.status,
          errorCode: providerError.code,
          errorType: providerError.type,
          requestId: response.headers.get("x-request-id")?.slice(0, 100) || null,
        };

        if (response.status === 429 && (
          isQuotaFailure(providerError.code, providerError.type)
          || /quota|billing|payment required/i.test(providerError.message || "")
        )) {
          throw intakeError("AI_QUOTA_EXCEEDED", "The AI provider reports that account quota or billing is unavailable.", diagnostic);
        }
        if (response.status === 401) {
          throw intakeError("AI_INVALID_API_KEY", "The AI provider rejected its configured API key.", diagnostic);
        }
        if (response.status === 403
          || /model_not_found|model_access/.test(`${providerError.code || ""} ${providerError.type || ""}`.toLowerCase())
          || (response.status === 404 && /model/i.test(providerError.message || ""))) {
          throw intakeError("AI_MODEL_ACCESS", "The configured AI model is unavailable to this account.", diagnostic);
        }
        if (response.status === 429) {
          const retryAfterMs = getRetryAfterMs(response);
          if (attempt < 2) {
            const delayMs = retryAfterMs ?? 500 * (2 ** attempt);
            const remainingMs = timeoutMs - (Date.now() - startedAt);
            if (delayMs < remainingMs) {
              await waitForRetry(delayMs, controller.signal);
              continue;
            }
          }
          throw intakeError("AI_RATE_LIMITED", "The AI provider is temporarily rate-limited. Please try again later.", {
            ...diagnostic,
            retryAfterSeconds: retryAfterMs == null ? null : Math.ceil(retryAfterMs / 1000),
          });
        }
        throw intakeError("AI_PROVIDER_ERROR", "The AI provider returned an error while processing this request.", diagnostic);
      }

      let body;
      try {
        body = await response.json();
      } catch {
        throw intakeError("AI_INVALID_RESPONSE", "The AI provider returned an invalid response.");
      }
      const content = body.choices?.[0]?.message?.content;
      if (!content) {
        throw intakeError("AI_INVALID_RESPONSE", "The AI provider returned no structured content.");
      }
      return { content, model };
    }
    throw intakeError("AI_RATE_LIMITED", "The AI provider is temporarily rate-limited. Please try again later.");
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted) {
      throw intakeError("AI_TIMEOUT", "The AI workload analysis timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
