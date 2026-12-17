import { afterEach, describe, expect, it, vi } from "vitest";
import { callIntakeModel } from "../src/services/workloadIntakeService.js";

const description = "We run a support chatbot with 40000 requests each month.";
const goodBody = {
  choices: [{ message: { content: "{\"workloads\":[]}" } }],
};

function providerResponse(status, error, headers = {}) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("callIntakeModel provider error handling", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("retries a temporary 429 and respects Retry-After", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const startedAt = Date.now();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(providerResponse(429, { code: "rate_limit_exceeded", type: "rate_limit_error" }, { "retry-after": "0.02" }))
      .mockResolvedValueOnce(new Response(JSON.stringify(goodBody), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description)).resolves.toMatchObject({ model: "gpt-4.1-mini" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(15);
  });

  it("does not retry quota or billing failures", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse(429, { code: "insufficient_quota", type: "insufficient_quota", message: "Quota exceeded" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(callIntakeModel(description)).rejects.toMatchObject({
      code: "AI_QUOTA_EXCEEDED",
      diagnostic: { httpStatus: 429, errorCode: "insufficient_quota" },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("classifies an invalid API key without exposing provider body text", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      providerResponse(401, { code: "invalid_api_key", type: "authentication_error", message: "secret provider detail" }),
    ));

    await expect(callIntakeModel(description)).rejects.toMatchObject({
      code: "AI_INVALID_API_KEY",
      diagnostic: { httpStatus: 401, errorCode: "invalid_api_key" },
    });
  });

  it("classifies model access errors", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      providerResponse(404, { code: "model_not_found", type: "invalid_request_error" }),
    ));

    await expect(callIntakeModel(description)).rejects.toMatchObject({
      code: "AI_MODEL_ACCESS",
      diagnostic: { httpStatus: 404, errorCode: "model_not_found" },
    });
  });

  it("classifies connection resets without leaking low-level errors", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    const reset = new TypeError("fetch failed");
    reset.cause = { code: "ECONNRESET" };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(reset));

    await expect(callIntakeModel(description)).rejects.toMatchObject({
      code: "AI_CONNECTION_RESET",
      message: "The connection to the AI provider was reset.",
    });
  });

  it("keeps the configured request timeout active", async () => {
    vi.stubEnv("LLM_INTAKE_API_KEY", "test-secret");
    vi.stubEnv("LLM_INTAKE_TIMEOUT_MS", "20");
    vi.stubGlobal("fetch", vi.fn((url, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    })));

    await expect(callIntakeModel(description)).rejects.toMatchObject({ code: "AI_TIMEOUT" });
  });
});
