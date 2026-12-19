import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { reserveIntakeBudget, settleIntakeBudget, markIntakeBudgetUnknown } = vi.hoisted(() => ({
  reserveIntakeBudget: vi.fn(),
  settleIntakeBudget: vi.fn(),
  markIntakeBudgetUnknown: vi.fn(),
}));

vi.mock("../src/services/workloadIntakeService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, callIntakeModel: vi.fn() };
});

vi.mock("../src/services/intakeBudgetService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    reserveIntakeBudget,
    settleIntakeBudget,
    markIntakeBudgetUnknown,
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

function mockSuccessfulIntake(content = JSON.stringify(validExtraction)) {
  callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
    const reservation = await onAttempt({ provider: "groq", model: "openai/gpt-oss-120b" });
    return {
      content,
      provider: "groq",
      model: "openai/gpt-oss-120b",
      usage: { promptTokens: 100, completionTokens: 40 },
      reservationId: reservation.id,
      durationMs: 12,
      httpStatus: 200,
    };
  });
}

describe("POST /api/intake/parse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIntakeProtectionForTests();
    reserveIntakeBudget.mockImplementation(async ({ provider, model }) => ({
      id: `reservation-${reserveIntakeBudget.mock.calls.length}`,
      provider,
      model,
      reservationAmountUsd: 0.01,
      spentUsd: 0,
      reservedUsd: 0.01,
    }));
    settleIntakeBudget.mockResolvedValue({
      currency: "USD",
      spentUsd: 0.001,
      reservedUsd: 0,
      dailyLimitUsd: 5,
    });
    markIntakeBudgetUnknown.mockResolvedValue(undefined);
  });

  it("returns valid structured extraction", async () => {
    mockSuccessfulIntake();
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with 40000 requests each month." });
    expect(response.status).toBe(200);
    expect(response.body.provider).toBe("groq");
    expect(response.body.model).toBe("openai/gpt-oss-120b");
    expect(response.body.workloads[0].provider).toBe("OpenAI");
    expect(response.body.workloads[0].fieldSources.taskType).toBe("inferred");
    expect(settleIntakeBudget).toHaveBeenCalledWith("reservation-1", {
      promptTokens: 100,
      completionTokens: 40,
    });
    expect(response.body.spendingGuard).toMatchObject({
      estimatedDailySpend: 0.001,
      dailyLimit: 5,
      isEstimated: true,
    });
  });

  it("supports multiple workload extraction", async () => {
    const multiple = { workloads: [validExtraction.workloads[0], { ...validExtraction.workloads[0], monthlyRequests: { value: 200000, source: "explicit" } }] };
    mockSuccessfulIntake(JSON.stringify(multiple));
    const response = await request(app).post("/api/intake/parse").send({ description: "We have two workloads with 40000 and 200000 monthly requests." });
    expect(response.status).toBe(200);
    expect(response.body.workloads).toHaveLength(2);
  });

  it("returns missing fields as null", async () => {
    const missing = structuredClone(validExtraction);
    missing.workloads[0].monthlyRequests = { value: null, source: "missing" };
    mockSuccessfulIntake(JSON.stringify(missing));
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a chatbot but did not provide monthly volume." });
    expect(response.status).toBe(200);
    expect(response.body.workloads[0].monthlyRequests).toBeNull();
  });

  it("rejects invalid provider", async () => {
    const invalid = structuredClone(validExtraction);
    invalid.workloads[0].provider = { value: "Unknown Provider", source: "explicit" };
    mockSuccessfulIntake(JSON.stringify(invalid));
    const response = await request(app).post("/api/intake/parse").send({ description: "We use a model from an unsupported provider every month." });
    expect(response.status).toBe(422);
  });

  it("rejects invalid model/provider combinations", async () => {
    const invalid = structuredClone(validExtraction);
    invalid.workloads[0].model = { value: "claude-opus-5-5", source: "explicit" };
    mockSuccessfulIntake(JSON.stringify(invalid));
    const response = await request(app).post("/api/intake/parse").send({ description: "We use an OpenAI provider with a Claude model every month." });
    expect(response.status).toBe(422);
  });

  it("rejects invalid JSON", async () => {
    mockSuccessfulIntake("not json");
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(502);
    expect(response.body.code).toBe("AI_INVALID_JSON");
    expect(response.body.manualFallback).toBe(true);
  });

  it("rejects invalid Zod schema", async () => {
    mockSuccessfulIntake(JSON.stringify({ workloads: [{}] }));
    const response = await request(app).post("/api/intake/parse").send({ description: "Please extract this support chatbot workload description." });
    expect(response.status).toBe(422);
  });

  it.each([
    ["task type", "taskType", "Unapproved task"],
    ["quality requirement", "quality", "Unapproved quality"],
  ])("returns manual fallback for an invalid extracted %s", async (label, field, value) => {
    const invalid = structuredClone(validExtraction);
    invalid.workloads[0][field] = { value, source: "inferred" };
    mockSuccessfulIntake(JSON.stringify(invalid));

    const response = await request(app)
      .post("/api/intake/parse")
      .send({ description: `This workload description tests an invalid extracted ${label}.` });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("AI_INVALID_SCHEMA");
    expect(response.body.manualFallback).toBe(true);
    expect(settleIntakeBudget).toHaveBeenCalledOnce();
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
      await onAttempt({ provider: "groq", model: "openai/gpt-oss-120b" });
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
    mockSuccessfulIntake();
    for (let index = 0; index < 5; index += 1) {
      await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    }
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(response.status).toBe(429);
  });

  it("rejects requests when the atomic daily budget reservation is exhausted", async () => {
    const exhausted = new Error("daily budget full");
    exhausted.code = "DAILY_INTAKE_LIMIT";
    reserveIntakeBudget.mockRejectedValueOnce(exhausted);
    mockSuccessfulIntake();
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(response.status).toBe(429);
    expect(response.body.code).toBe("DAILY_INTAKE_LIMIT");
    expect(response.body.manualFallback).toBe(true);
    expect(reserveIntakeBudget).toHaveBeenCalledOnce();
  });

  it("fails closed to manual entry when the budget ledger is unavailable", async () => {
    const unavailable = new Error("database details must not leak");
    unavailable.code = "BUDGET_UNAVAILABLE";
    reserveIntakeBudget.mockRejectedValueOnce(unavailable);
    mockSuccessfulIntake();
    const response = await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("BUDGET_UNAVAILABLE");
    expect(response.body.manualFallback).toBe(true);
    expect(response.body.message).not.toContain("database details");
    expect(reserveIntakeBudget).toHaveBeenCalledOnce();
  });

  it("settles usage even when a provider response has no extraction content", async () => {
    const failure = new Error("safe provider response error");
    failure.code = "AI_INVALID_RESPONSE";
    failure.reservationId = "reservation-1";
    failure.usage = { promptTokens: 120, completionTokens: 0 };
    callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
      await onAttempt({ provider: "groq", model: "openai/gpt-oss-120b" });
      throw failure;
    });

    const response = await request(app)
      .post("/api/intake/parse")
      .send({ description: "We run a support chatbot and need monthly volume extraction." });

    expect(response.status).toBe(502);
    expect(settleIntakeBudget).toHaveBeenCalledWith("reservation-1", {
      promptTokens: 120,
      completionTokens: 0,
    });
    expect(markIntakeBudgetUnknown).not.toHaveBeenCalled();
  });

  it("reserves budget before every provider retry", async () => {
    callIntakeModel.mockImplementation(async (description, { onAttempt } = {}) => {
      await onAttempt({ provider: "groq", model: "openai/gpt-oss-120b" });
      const lastReservation = await onAttempt({ provider: "groq", model: "openai/gpt-oss-120b" });
      return {
        content: JSON.stringify(validExtraction),
        provider: "groq",
        model: "openai/gpt-oss-120b",
        usage: { promptTokens: 100, completionTokens: 40 },
        reservationId: lastReservation.id,
        durationMs: 12,
        httpStatus: 200,
      };
    });
    const response = await request(app)
      .post("/api/intake/parse")
      .send({ description: "We run a support chatbot and need monthly volume extraction." });
    expect(response.status).toBe(200);
    expect(reserveIntakeBudget).toHaveBeenCalledTimes(2);
    expect(markIntakeBudgetUnknown).toHaveBeenCalledWith("reservation-1");
    expect(settleIntakeBudget).toHaveBeenCalledWith("reservation-2", {
      promptTokens: 100,
      completionTokens: 40,
    });
  });

  it("does not call an external provider in automated tests", async () => {
    mockSuccessfulIntake();
    await request(app).post("/api/intake/parse").send({ description: "We run a support chatbot with predictable monthly volume." });
    expect(reserveIntakeBudget).toHaveBeenCalledOnce();
    expect(settleIntakeBudget).toHaveBeenCalledOnce();
    expect(callIntakeModel).toHaveBeenCalledOnce();
  });
});
