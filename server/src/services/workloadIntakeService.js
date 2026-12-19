import { z } from "zod";
import { MODEL_CATALOGUE, PROVIDERS } from "../data/modelCatalogue.js";
import {
  getInputTokenUpperBound,
  MAX_COMPLETION_TOKENS,
  MAX_INPUT_TOKENS,
} from "./intakeBudgetService.js";

export const TASK_TYPES = [
  "Chat",
  "Classification / Extraction",
  "Summarization",
  "Code Generation",
  "RAG / Q&A",
  "Agentic / Multi-step",
];
export const QUALITY_REQUIREMENTS = [
  "Must stay frontier",
  "Good enough is fine",
  "Cheapest that works",
];

const fieldSourceSchema = z.enum(["explicit", "inferred", "missing"]);
const nullableString = (values) => z.object({
  value: values ? z.enum(values).nullable() : z.string().nullable(),
  source: fieldSourceSchema,
}).strict();
const nullableNumber = z.object({
  value: z.number().int().nullable(),
  source: fieldSourceSchema,
}).strict();
const nullablePercentage = z.object({
  value: z.number().min(0).max(100).nullable(),
  source: fieldSourceSchema,
}).strict();

const extractedWorkloadSchema = z.object({
  provider: nullableString(PROVIDERS),
  model: nullableString(MODEL_CATALOGUE.map((model) => model.modelId)),
  monthlyRequests: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 100_000_000),
  { message: "Monthly requests must be from 1 to 100 million." }),
  inputTokens: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 1_000_000),
  { message: "Input tokens must be from 1 to 1 million." }),
  outputTokens: nullableNumber.refine((field) =>
    field.value === null || (field.value >= 1 && field.value <= 1_000_000),
  { message: "Output tokens must be from 1 to 1 million." }),
  taskType: nullableString(TASK_TYPES),
  quality: nullableString(QUALITY_REQUIREMENTS),
  repeatedPrefixPercentage: nullablePercentage,
  batchPercentage: nullablePercentage,
}).strict().superRefine((workload, context) => {
  if (workload.model.value) {
    const valid = Boolean(workload.provider.value) && MODEL_CATALOGUE.some((model) =>
      model.provider === workload.provider.value && model.modelId === workload.model.value,
    );
    if (!valid) {
      context.addIssue({
        code: "custom",
        path: ["model", "value"],
        message: "Model is not valid for the selected provider.",
      });
    }
  }
});

export const extractionResponseSchema = z.object({
  workloads: z.array(extractedWorkloadSchema).min(1).max(25),
}).strict();

function nullableJsonType(type, options = {}) {
  return { type: [type, "null"], ...options };
}

function structuredField(valueSchema) {
  return {
    type: "object",
    properties: {
      value: valueSchema,
      source: { type: "string", enum: ["explicit", "inferred", "missing"] },
    },
    required: ["value", "source"],
    additionalProperties: false,
  };
}

const extractionJsonSchema = {
  type: "object",
  properties: {
    workloads: {
      type: "array",
      items: {
        type: "object",
        properties: {
          provider: structuredField(nullableJsonType("string", { enum: [...PROVIDERS, null] })),
          model: structuredField(nullableJsonType("string", {
            enum: [...MODEL_CATALOGUE.map((model) => model.modelId), null],
          })),
          monthlyRequests: structuredField(nullableJsonType("integer", { minimum: 1, maximum: 100_000_000 })),
          inputTokens: structuredField(nullableJsonType("integer", { minimum: 1, maximum: 1_000_000 })),
          outputTokens: structuredField(nullableJsonType("integer", { minimum: 1, maximum: 1_000_000 })),
          taskType: structuredField(nullableJsonType("string", { enum: [...TASK_TYPES, null] })),
          quality: structuredField(nullableJsonType("string", { enum: [...QUALITY_REQUIREMENTS, null] })),
          repeatedPrefixPercentage: structuredField(nullableJsonType("number", { minimum: 0, maximum: 100 })),
          batchPercentage: structuredField(nullableJsonType("number", { minimum: 0, maximum: 100 })),
        },
        required: [
          "provider",
          "model",
          "monthlyRequests",
          "inputTokens",
          "outputTokens",
          "taskType",
          "quality",
          "repeatedPrefixPercentage",
          "batchPercentage",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["workloads"],
  additionalProperties: false,
};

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
  return JSON.parse(content.trim());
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

export function getIntakeProviderConfig() {
  const provider = process.env.LLM_INTAKE_PROVIDER || "groq";
  if (provider !== "groq") {
    throw intakeError("AI_PROVIDER_CONFIG", "The configured AI intake provider is not supported.");
  }

  const baseUrl = process.env.LLM_INTAKE_BASE_URL || "https://api.groq.com/openai/v1";
  const model = process.env.LLM_INTAKE_MODEL || "openai/gpt-oss-120b";
  let endpoint;
  try {
    const parsedBaseUrl = new URL(baseUrl);
    if (parsedBaseUrl.protocol !== "https:" && parsedBaseUrl.hostname !== "localhost") {
      throw new Error("An HTTPS API base URL is required.");
    }
    endpoint = new URL("chat/completions", `${parsedBaseUrl.toString().replace(/\/+$/, "")}/`).toString();
  } catch {
    throw intakeError("AI_PROVIDER_CONFIG", "The configured AI intake endpoint is invalid.");
  }

  return { provider, baseUrl, endpoint, model };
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

  if (typeof onAttempt !== "function") {
    throw intakeError("AI_BUDGET_REQUIRED", "AI intake requires a successful daily budget reservation.");
  }

  const { provider, endpoint, model } = getIntakeProviderConfig();
  const timeoutMs = Number(process.env.LLM_INTAKE_TIMEOUT_MS || 15000);
  const controller = new AbortController();
  const startedAt = Date.now();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const requestBody = {
        model,
        temperature: 0,
        max_completion_tokens: MAX_COMPLETION_TOKENS,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "meterline_workload_extraction",
            strict: true,
            schema: extractionJsonSchema,
          },
        },
        messages: [
          {
            role: "system",
            content: `Extract only workload facts from the user description. Never calculate costs or invent facts. Use exact catalogue model IDs and these providers: ${PROVIDERS.join(", ")}. Use task values: ${TASK_TYPES.join(", ")}. Use quality values: ${QUALITY_REQUIREMENTS.join(", ")}. Every field must be an object with value (number, string, or null) and source (explicit, inferred, or missing). Missing unknown fields must be null.`,
          },
          { role: "user", content: description },
        ],
      };
      const serializedRequestBody = JSON.stringify(requestBody);
      const estimatedInputTokens = getInputTokenUpperBound(serializedRequestBody);
      if (estimatedInputTokens > MAX_INPUT_TOKENS) {
        throw intakeError("AI_REQUEST_TOO_LARGE", "The AI intake request exceeds the supported token budget.");
      }

      let reservation;
      try {
        reservation = await onAttempt({
          provider,
          model,
          maxInputTokens: MAX_INPUT_TOKENS,
          maxCompletionTokens: requestBody.max_completion_tokens,
        });
      } catch (error) {
        if (error.code) throw error;
        throw intakeError("BUDGET_UNAVAILABLE", "The AI intake budget ledger is unavailable.");
      }

      let response;
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: serializedRequestBody,
          signal: controller.signal,
        });
      } catch (error) {
        if (error.name === "AbortError" || controller.signal.aborted) {
          throw intakeError("AI_TIMEOUT", "The AI workload analysis timed out.", {
            durationMs: Date.now() - startedAt,
          });
        }
        if (["AI_RATE_LIMITED", "AI_QUOTA_EXCEEDED", "AI_MODEL_ACCESS", "AI_PROVIDER_CONFIG",
          "AI_BUDGET_REQUIRED", "DAILY_INTAKE_LIMIT", "BUDGET_UNAVAILABLE"].includes(error.code)) {
          throw error;
        }
        const networkCode = error.cause?.code || error.code;
        if (networkCode === "ECONNRESET") {
          throw intakeError("AI_CONNECTION_RESET", "The connection to the AI provider was reset.", {
            durationMs: Date.now() - startedAt,
          });
        }
        throw intakeError("AI_CONNECTION_ERROR", "Could not connect to the AI provider.", {
          durationMs: Date.now() - startedAt,
        });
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
          durationMs: Date.now() - startedAt,
        };

        if (response.status === 401) {
          throw intakeError("AI_INVALID_API_KEY", "The AI provider rejected its configured API key.", diagnostic);
        }
        if (response.status === 402
          || isQuotaFailure(providerError.code, providerError.type)
          || /quota|billing|payment required/i.test(providerError.message || "")) {
          throw intakeError("AI_QUOTA_EXCEEDED", "The AI provider reports that account quota or billing is unavailable.", diagnostic);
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
        throw intakeError("AI_INVALID_JSON", "The AI provider returned invalid JSON.", {
          httpStatus: response.status,
          durationMs: Date.now() - startedAt,
        });
      }
      const usage = body.usage
        && Number.isSafeInteger(body.usage.prompt_tokens)
        && body.usage.prompt_tokens >= 0
        && Number.isSafeInteger(body.usage.completion_tokens)
        && body.usage.completion_tokens >= 0
        ? {
          promptTokens: body.usage.prompt_tokens,
          completionTokens: body.usage.completion_tokens,
        }
        : null;
      const content = body.choices?.[0]?.message?.content;
      if (!content) {
        const error = intakeError("AI_INVALID_RESPONSE", "The AI provider returned no structured content.", {
          httpStatus: response.status,
          durationMs: Date.now() - startedAt,
        });
        error.usage = usage;
        error.reservationId = reservation.id;
        throw error;
      }
      return {
        content,
        model,
        provider,
        usage,
        reservationId: reservation.id,
        durationMs: Date.now() - startedAt,
        httpStatus: response.status,
      };
    }
    throw intakeError("AI_RATE_LIMITED", "The AI provider is temporarily rate-limited. Please try again later.");
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted) {
      throw intakeError("AI_TIMEOUT", "The AI workload analysis timed out.", {
        durationMs: Date.now() - startedAt,
      });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
