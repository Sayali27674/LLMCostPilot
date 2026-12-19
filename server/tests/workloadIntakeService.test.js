import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callIntakeModel,
  extractionResponseSchema,
  parseJsonResponse,
} from "../src/services/workloadIntakeService.js";

const description = "We run a support chatbot with 40000 requests each month.";
const goodBody = {
  choices: [{ message: { content: "{\"workloads\":[]}" } }],
  usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 },
};
const reservation = { id: "00000000-0000-4000-8000-000000000001" };

function onAttempt() {
  return vi.fn().mockResolvedValue(reservation);
}

function providerResponse(status, error, headers = {}) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("callIntakeModel provider error handling", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_INTAKE_PROVIDER", "groq");
    vi.stubEnv("LLM_INTAKE_BASE_URL", "https://api.groq.com/openai/v1");
    vi.stubEnv("LLM_INTAKE_MODEL", "openai/gpt-oss-120b");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses Groq's compatible endpoint, configured model, and strict JSON schema", async () => {
    vi.stubEnv("LLM_INTAKE_PROVIDER", "groq");
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubEnv("LLM_INTAKE_BASE_URL", "https://api.groq.com/openai/v1");
    vi.stubEnv("LLM_INTAKE_MODEL", "openai/gpt-oss-120b");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(goodBody), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const reserve = onAttempt();

    await expect(callIntakeModel(description, { onAttempt: reserve })).resolves.toMatchObject({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      usage: { promptTokens: 100, completionTokens: 40 },
      reservationId: reservation.id,
      httpStatus: 200,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/chat/completions");
    const options = fetchMock.mock.calls[0][1];
    expect(options.headers.Authorization).toBe("Bearer test-secret");
    const body = JSON.parse(options.body);
    expect(body.model).toBe("openai/gpt-oss-120b");
    expect(body.response_format).toMatchObject({
      type: "json_schema",
      json_schema: { name: "meterline_workload_extraction", strict: true },
    });
    expect(body.max_completion_tokens).toBeGreaterThan(0);
    expect(reserve).toHaveBeenCalledWith(expect.objectContaining({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: expect.any(Number),
    }));
    expect(options.signal.aborted).toBe(false);
  });

  it("fails closed when no daily budget reservation callback is provided", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description)).rejects.toMatchObject({ code: "AI_BUDGET_REQUIRED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not make a provider request when the API key is missing", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description, { onAttempt: onAttempt() }))
      .rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed provider JSON", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not-json", { status: 200 })));

    await expect(callIntakeModel(description, { onAttempt: onAttempt() }))
      .rejects.toMatchObject({ code: "AI_INVALID_JSON" });
  });

  it("preserves usage metadata when a valid provider response has no content", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [],
      usage: { prompt_tokens: 120, completion_tokens: 0 },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description, { onAttempt: onAttempt() }))
      .rejects.toMatchObject({
        code: "AI_INVALID_RESPONSE",
        reservationId: reservation.id,
        usage: { promptTokens: 120, completionTokens: 0 },
      });
  });

  it("validates provider/model pairs and strict task and quality enums", () => {
    const validField = (value) => ({ value, source: "explicit" });
    const valid = {
      workloads: [{
        provider: validField("OpenAI"),
        model: validField("gpt-5.4-mini"),
        monthlyRequests: validField(100),
        inputTokens: validField(100),
        outputTokens: validField(20),
        taskType: validField("Chat"),
        quality: validField("Good enough is fine"),
        repeatedPrefixPercentage: validField(0),
        batchPercentage: validField(0),
      }],
    };

    expect(extractionResponseSchema.safeParse(valid).success).toBe(true);
    expect(extractionResponseSchema.safeParse({
      workloads: [{ ...valid.workloads[0], provider: validField(null) }],
    }).success).toBe(false);
    expect(extractionResponseSchema.safeParse({
      workloads: [{ ...valid.workloads[0], taskType: validField("Unknown task") }],
    }).success).toBe(false);
    expect(extractionResponseSchema.safeParse({
      workloads: [{ ...valid.workloads[0], quality: validField("Unknown quality") }],
    }).success).toBe(false);
  });

  it("parses raw JSON without accepting markdown fences", () => {
    expect(() => parseJsonResponse("```json\n{}\n```")).toThrow();
  });

  it("retries a temporary 429 and respects Retry-After", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const startedAt = Date.now();
    const reserve = onAttempt();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(providerResponse(429, { code: "rate_limit_exceeded", type: "rate_limit_error" }, { "retry-after": "0.02" }))
      .mockResolvedValueOnce(new Response(JSON.stringify(goodBody), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description, { onAttempt: reserve })).resolves.toMatchObject({
      model: "openai/gpt-oss-120b",
      provider: "groq",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(reserve).toHaveBeenCalledTimes(2);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(15);
  });

  it("does not retry quota or billing failures", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const reserve = onAttempt();
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse(429, { code: "insufficient_quota", type: "insufficient_quota", message: "Quota exceeded" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description, { onAttempt: reserve })).rejects.toMatchObject({
      code: "AI_QUOTA_EXCEEDED",
      diagnostic: { httpStatus: 429, errorCode: "insufficient_quota" },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(reserve).toHaveBeenCalledOnce();
  });

  it("classifies an invalid API key without exposing provider body text", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const reserve = onAttempt();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      providerResponse(401, { code: "invalid_api_key", type: "authentication_error", message: "secret provider detail" }),
    ));

    await expect(callIntakeModel(description, { onAttempt: reserve })).rejects.toMatchObject({
      code: "AI_INVALID_API_KEY",
      diagnostic: { httpStatus: 401, errorCode: "invalid_api_key" },
    });
  });

  it("classifies model access errors", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const reserve = onAttempt();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      providerResponse(404, { code: "model_not_found", type: "invalid_request_error" }),
    ));

    await expect(callIntakeModel(description, { onAttempt: reserve })).rejects.toMatchObject({
      code: "AI_MODEL_ACCESS",
      diagnostic: { httpStatus: 404, errorCode: "model_not_found" },
    });
  });

  it("classifies connection resets without leaking low-level errors", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const reserve = onAttempt();
    const reset = new TypeError("fetch failed");
    reset.cause = { code: "ECONNRESET" };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(reset));

    await expect(callIntakeModel(description, { onAttempt: reserve })).rejects.toMatchObject({
      code: "AI_CONNECTION_RESET",
      message: "The connection to the AI provider was reset.",
    });
  });

  it("keeps the configured request timeout active", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubEnv("LLM_INTAKE_TIMEOUT_MS", "20");
    const reserve = onAttempt();
    vi.stubGlobal("fetch", vi.fn((url, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    })));

    await expect(callIntakeModel(description, { onAttempt: reserve })).rejects.toMatchObject({ code: "AI_TIMEOUT" });
  });
});
