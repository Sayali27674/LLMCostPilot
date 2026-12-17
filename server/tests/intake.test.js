import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/services/workloadIntakeService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    callIntakeModel: vi.fn(),
  };
});

import app from "../app.js";
import { callIntakeModel } from "../src/services/workloadIntakeService.js";
import { resetIntakeProtectionForTests } from "../routes/intakeRoutes.js";

const validExtraction = {
  workloads: [{
    provider: { value: "OpenAI", source: "explicit" },
    model: { value: "gpt-5.4-mini", source: "explicit" },
    monthlyRequests: { value: 40000, source: "explicit" },
    inputTokens: { value: 2000, source: "explicit" },
    outputTokens: { value: 500, source: "explicit" },
    taskType: { value: "Chat", source: "inferred" },
    quality: { value: "Good enough is fine", source: "inferred" },
    repeatedPrefixPercentage: { value: 25, source: "inferred" },
    batchPercentage: { value: 10, source: "missing" },
  }],
};

describe("POST /api/intake/parse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIntakeProtectionForTests();
  });

  it("returns valid structured extraction", async () => {
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(validExtraction), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with 40000 requests each month." });
    expect(response.status).toBe(200);
    expect(response.body.workloads[0].provider).toBe("OpenAI");
    expect(response.body.workloads[0].fieldSources.taskType).toBe("inferred");
  });

  it("supports multiple workload extraction", async () => {
    const multiple = { workloads: [validExtraction.workloads[0], { ...validExtraction.workloads[0], monthlyRequests: { value: 200000, source: "explicit" } }] };
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(multiple), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "We have two workloads with 40000 and 200000 monthly requests." });
    expect(response.status).toBe(200);
    expect(response.body.workloads).toHaveLength(2);
  });

  it("returns missing fields as null", async () => {
    const missing = structuredClone(validExtraction);
    missing.workloads[0].monthlyRequests = { value: null, source: "missing" };
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(missing), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a chatbot but did not provide monthly volume." });
    expect(response.status).toBe(200);
    expect(response.body.workloads[0].monthlyRequests).toBeNull();
  });

  it("rejects invalid provider", async () => {
    const invalid = structuredClone(validExtraction);
    invalid.workloads[0].provider = { value: "Unknown Provider", source: "explicit" };
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(invalid), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "We use a model from an unsupported provider every month." });
    expect(response.status).toBe(422);
  });

  it("rejects invalid model/provider combinations", async () => {
    const invalid = structuredClone(validExtraction);
    invalid.workloads[0].model = { value: "claude-opus-5-5", source: "explicit" };
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(invalid), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "We use an OpenAI provider with a Claude model every month." });
    expect(response.status).toBe(422);
  });

  it("rejects invalid JSON", async () => {
    callIntakeModel.mockResolvedValue({ content: "not json", model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(502);
  });

  it("rejects invalid Zod schema", async () => {
    callIntakeModel.mockResolvedValue({ content: JSON.stringify({ workloads: [{}] }), model: "gpt-4.1-mini" });
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(422);
  });

  it("handles provider timeout", async () => {
    const timeout = new Error("The AI workload analysis timed out.");
    timeout.code = "AI_TIMEOUT";
    callIntakeModel.mockRejectedValue(timeout);
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(504);
  });

  it("handles provider API failure", async () => {
    const failure = new Error("The AI provider could not process the workload description.");
    failure.code = "AI_PROVIDER_ERROR";
    callIntakeModel.mockRejectedValue(failure);
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(502);
  });

  it.each([
    ["temporary rate limit", "AI_RATE_LIMITED", 429, 429],
    ["quota exhaustion", "AI_QUOTA_EXCEEDED", 429, 429],
    ["request timeout", "AI_TIMEOUT", 504, null],
    ["invalid API key", "AI_INVALID_API_KEY", 502, 401],
    ["connection reset", "AI_CONNECTION_RESET", 502, null],
  ])("returns a safe manual fallback for %s", async (label, code, status, providerStatus) => {
    const failure = new Error("sensitive provider details should not be returned");
    failure.code = code;
    if (providerStatus) failure.diagnostic = { httpStatus: providerStatus };
    callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
      onAttempt?.();
      throw failure;
    });

    const response = await request(app)
      .post("/api/intake/parse")
      .send({ description: `This workload description is long enough to simulate ${label}.` });

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(response.body.manualFallback).toBe(true);
    expect(response.body.message).not.toContain("sensitive provider details");
    expect(response.body.providerDiagnostic?.httpStatus ?? null).toBe(providerStatus);
  });

  it("limits maximum input length", async () => {
    const response = await request(app).post("/api/intake/parse").send({ description: "a".repeat(4001) });
    expect(response.status).toBe(400);
  });

  it("rate limits repeated requests per IP", async () => {
    callIntakeModel.mockResolvedValue({ content: JSON.stringify(validExtraction), model: "gpt-4.1-mini" });
    for (let index = 0; index < 5; index += 1) {
      await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    }
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(response.status).toBe(429);
  });

  it("stops paid calls after the estimated $5 daily cap", async () => {
    process.env.LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD = "5";
    callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
      onAttempt?.();
      return { content: JSON.stringify(validExtraction), model: "gpt-4.1-mini" };
    });
    await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(response.status).toBe(429);
    delete process.env.LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD;
  });

  it("counts retry attempts toward the estimated daily cap", async () => {
    process.env.LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD = "2.5";
    callIntakeModel.mockImplementationOnce(async (description, { onAttempt } = {}) => {
      onAttempt?.();
      return { content: JSON.stringify(validExtraction), model: "gpt-4.1-mini" };
    });
    callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
      onAttempt?.();
      onAttempt?.();
      return { content: JSON.stringify(validExtraction), model: "gpt-4.1-mini" };
    });

    await request(app)
      .post("/api/intake/parse")
      .send({ description: "We run a support chatbot and need monthly volume extraction." });
    const response = await request(app)
      .post("/api/intake/parse")
      .send({ description: "We run a support chatbot and need monthly volume extraction." });

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("DAILY_INTAKE_LIMIT");
    expect(response.body.manualFallback).toBe(true);
    delete process.env.LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD;
  });
});
