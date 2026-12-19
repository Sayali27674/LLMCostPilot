import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));

vi.mock("../src/db/prisma.js", () => ({ default: prisma }));

import {
  DAILY_INTAKE_BUDGET_USD,
  MAX_COMPLETION_TOKENS,
  MAX_INPUT_TOKENS,
  getIntakeReservationCost,
  markIntakeBudgetUnknown,
  reserveIntakeBudget,
  settleIntakeBudget,
  validateGroqPricing,
} from "../src/services/intakeBudgetService.js";

describe("persistent Groq intake budget", () => {
  let transaction;

  beforeEach(() => {
    vi.clearAllMocks();
    transaction = {
      $queryRaw: vi.fn(),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    prisma.$transaction.mockImplementation((callback) => callback(transaction));
  });

  it("calculates a maximum-request reservation from Groq model rates", () => {
    expect(DAILY_INTAKE_BUDGET_USD).toBe(5);
    expect(getIntakeReservationCost("openai/gpt-oss-120b")).toBeCloseTo(
      (MAX_INPUT_TOKENS * 0.33 + MAX_COMPLETION_TOKENS * 0.71) / 1_000_000,
      8,
    );
    expect(getIntakeReservationCost("openai/gpt-oss-20b")).toBeCloseTo(
      (MAX_INPUT_TOKENS * 0.17 + MAX_COMPLETION_TOKENS * 0.36) / 1_000_000,
      7,
    );
    expect(() => getIntakeReservationCost("unpriced-model")).toThrow();
  });

  it("atomically reserves the daily amount and records the provider and model", async () => {
    transaction.$queryRaw.mockResolvedValue([{ spentUsd: "0", reservedUsd: "0.01373632" }]);

    const result = await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    });

    expect(result.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(result.reservationAmountUsd).toBe(0.02693632);
    expect(result.dailyLimitUsd).toBe(DAILY_INTAKE_BUDGET_USD);
    const reservationSql = transaction.$queryRaw.mock.calls[0][0].join("");
    expect(reservationSql).toContain("ON CONFLICT");
    expect(reservationSql).toContain("<= ");
    expect(transaction.$queryRaw.mock.calls[0].slice(1)).toContain("0.02693632");
    const insertSql = transaction.$executeRaw.mock.calls[0][0].join("");
    expect(insertSql).toContain('"IntakeBudgetReservation"');
    expect(transaction.$executeRaw.mock.calls[0].slice(1)).toContain("groq");
    expect(transaction.$executeRaw.mock.calls[0].slice(1)).toContain("openai/gpt-oss-120b");
  });

  it("rejects atomically when the remaining daily budget is insufficient", async () => {
    transaction.$queryRaw.mockResolvedValue([]);

    await expect(reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    })).rejects.toMatchObject({ code: "DAILY_INTAKE_LIMIT" });
    expect(transaction.$executeRaw).not.toHaveBeenCalled();
  });

  it("fails closed when the PostgreSQL ledger is unavailable", async () => {
    prisma.$transaction.mockRejectedValue(new Error("private database detail"));

    await expect(reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    })).rejects.toMatchObject({
      code: "BUDGET_UNAVAILABLE",
      message: "The AI intake budget ledger is unavailable.",
    });
  });

  it("settles actual provider usage and releases the reservation", async () => {
    transaction.$queryRaw.mockResolvedValue([{
      utcDate: "2026-12-19",
      reservedUsd: "0.01637632",
      status: "RESERVED",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      spentUsd: "0.5",
      dailyReservedUsd: "0.01637632",
    }]);

    const result = await settleIntakeBudget("00000000-0000-4000-8000-000000000001", {
      promptTokens: 100,
      completionTokens: 40,
    });

    expect(result.spentUsd).toBeCloseTo(0.5000614, 8);
    expect(result.reservedUsd).toBe(0);
    expect(result.status).toBe("SETTLED");
    expect(result.overageUsd).toBe(0);
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(2);
    expect(transaction.$executeRaw.mock.calls[0].join("")).toContain('"spentUsd" = "spentUsd" +');
    const settlementValues = transaction.$executeRaw.mock.calls[1].slice(1);
    expect(settlementValues).toContain(100);
    expect(settlementValues).toContain(40);
    expect(settlementValues).toContain("SETTLED");
  });

  it("settles actual usage even when it exceeds the preflight token estimate", async () => {
    transaction.$queryRaw.mockResolvedValue([{
      utcDate: "2026-12-19",
      reservedUsd: "0.001",
      status: "RESERVED",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      spentUsd: "0",
      dailyReservedUsd: "0.001",
    }]);

    const result = await settleIntakeBudget("00000000-0000-4000-8000-000000000001", {
      promptTokens: MAX_INPUT_TOKENS + 1,
      completionTokens: 40,
    });

    expect(result.spentUsd).toBeGreaterThan(0.001);
    expect(result.status).toBe("OVERRUN");
    expect(result.overageUsd).toBeGreaterThan(0);
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(2);
    const settlementValues = transaction.$executeRaw.mock.calls[1].slice(1);
    expect(settlementValues).toContain("OVERRUN");
  });

  it("retains a failed request's reservation as unknown", async () => {
    await markIntakeBudgetUnknown("00000000-0000-4000-8000-000000000001");
    expect(prisma.$executeRaw).toHaveBeenCalledOnce();
    expect(prisma.$executeRaw.mock.calls[0].join("")).toContain("'UNKNOWN'");
  });

  it("defaults max completion tokens to the enforced limit", async () => {
    transaction.$queryRaw.mockResolvedValue([{ spentUsd: "0", reservedUsd: "0" }]);

    await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    });

    const insertValues = transaction.$executeRaw.mock.calls[0].slice(1);
    expect(insertValues).toContain(MAX_COMPLETION_TOKENS);
    expect(insertValues).toContain(MAX_INPUT_TOKENS);
  });

  it("rejects token limits above the enforced maximum", () => {
    expect(() =>
      getIntakeReservationCost("openai/gpt-oss-120b", MAX_INPUT_TOKENS + 1, MAX_COMPLETION_TOKENS)
    ).toThrow("The intake request exceeded the configured token limits.");
    expect(() =>
      getIntakeReservationCost("openai/gpt-oss-120b", MAX_INPUT_TOKENS, MAX_COMPLETION_TOKENS + 1)
    ).toThrow("The intake request exceeded the configured token limits.");
    expect(() =>
      getIntakeReservationCost("openai/gpt-oss-120b", 0, MAX_COMPLETION_TOKENS)
    ).toThrow("The intake request exceeded the configured token limits.");
  });

  it("rejects invalid pricing with non-positive or missing rates", () => {
    expect(() => validateGroqPricing(null)).toThrow("The configured Groq model pricing is invalid.");
    expect(() => validateGroqPricing({ inputCentsPerMillion: 0, outputCentsPerMillion: 71 }))
      .toThrow("The configured Groq model pricing is invalid.");
    expect(() => validateGroqPricing({ inputCentsPerMillion: 33, outputCentsPerMillion: -5 }))
      .toThrow("The configured Groq model pricing is invalid.");
    expect(() => validateGroqPricing({ inputCentsPerMillion: 33 })).toThrow(
      "The configured Groq model pricing is invalid.",
    );
  });

  it("repeated settlement of the same reservation is idempotent", async () => {
    transaction.$queryRaw.mockResolvedValue([{
      utcDate: "2026-12-19",
      reservedUsd: "0.01637632",
      status: "RESERVED",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      spentUsd: "0.5",
      dailyReservedUsd: "0.01637632",
      actualUsd: "0.00006140",
      overageUsd: "0",
      tokenLimitExceeded: false,
    }]);

    const first = await settleIntakeBudget("00000000-0000-4000-8000-000000000001", {
      promptTokens: 100,
      completionTokens: 40,
    });
    expect(first.alreadySettled).toBe(false);
    expect(first.status).toBe("SETTLED");
    expect(first.actualUsd).toBeCloseTo(0.0000614, 8);

    transaction.$queryRaw.mockResolvedValue([{
      utcDate: "2026-12-19",
      reservedUsd: "0.01637632",
      status: "SETTLED",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      spentUsd: "0.5000614",
      dailyReservedUsd: "0.01637632",
      actualUsd: "0.00006140",
      overageUsd: "0",
      tokenLimitExceeded: false,
    }]);

    const second = await settleIntakeBudget("00000000-0000-4000-8000-000000000001", {
      promptTokens: 100,
      completionTokens: 40,
    });
    expect(second.alreadySettled).toBe(true);
    expect(second.status).toBe("SETTLED");
    expect(second.actualUsd).toBeCloseTo(0.0000614, 8);
  });

  it("settles a reservation previously marked unknown", async () => {
    transaction.$queryRaw.mockResolvedValue([{
      utcDate: "2026-12-19",
      reservedUsd: "0.01",
      status: "UNKNOWN",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      spentUsd: "0",
      dailyReservedUsd: "0.01",
      actualUsd: null,
      overageUsd: "0",
      tokenLimitExceeded: false,
    }]);

    const result = await settleIntakeBudget("00000000-0000-4000-8000-000000000001", {
      promptTokens: 100,
      completionTokens: 40,
    });
    expect(result.status).toBe("SETTLED");
    expect(result.alreadySettled).toBe(false);
    expect(result.spentUsd).toBeCloseTo(0.0000614, 8);
  });

  it("rolls over to a separate daily budget on the next UTC day", async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([{ spentUsd: "0", reservedUsd: "0.02693632" }])
      .mockResolvedValueOnce([{ spentUsd: "0", reservedUsd: "0.02693632" }]);

    const day1 = await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    }, { now: new Date("2026-12-19T10:00:00Z") });
    expect(day1.spentUsd).toBe(0);

    const day2 = await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    }, { now: new Date("2026-12-20T10:00:00Z") });
    expect(day2.spentUsd).toBe(0);
    expect(day2.reservedUsd).toBe(0.02693632);
    expect(day2.reservedUsd).toBe(day1.reservedUsd);
  });

  it("accumulates multiple reservations within the same UTC day (retry accounting)", async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([{ spentUsd: "0", reservedUsd: "0.02693632" }])
      .mockResolvedValueOnce([{ spentUsd: "0", reservedUsd: "0.02693632" }])
      .mockResolvedValueOnce([]);

    const first = await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    });
    expect(first.status).toBe("RESERVED");

    const second = await reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    });
    expect(second.status).toBe("RESERVED");

    await expect(reserveIntakeBudget({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxInputTokens: MAX_INPUT_TOKENS,
    })).rejects.toMatchObject({ code: "DAILY_INTAKE_LIMIT" });
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it("records monetary values with 8-decimal precision and avoids float comparison errors", () => {
    const cost = getIntakeReservationCost("openai/gpt-oss-120b");
    const expected = (64000 * 0.33 + 8192 * 0.71) / 1_000_000;
    expect(cost).toBe("0.02693632");
    expect(Number(cost)).toBeCloseTo(expected, 8);
  });
});
