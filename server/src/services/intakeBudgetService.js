import { randomUUID } from "node:crypto";
import prisma from "../db/prisma.js";

export const DAILY_INTAKE_BUDGET_USD = 5;
export const MAX_INPUT_TOKENS = 64_000;
export const MAX_COMPLETION_TOKENS = 8_192;
export const INPUT_TOKEN_SAFETY_OVERHEAD = 1_024;

const USD_SCALE = 100_000_000n;
const DAILY_INTAKE_BUDGET_UNITS = 500_000_000n;
const DAILY_INTAKE_BUDGET_DECIMAL = "5.00000000";
const GROQ_MODEL_PRICING = Object.freeze({
  "openai/gpt-oss-120b": Object.freeze({
    inputCentsPerMillion: 33,
    outputCentsPerMillion: 71,
  }),
  "openai/gpt-oss-20b": Object.freeze({
    inputCentsPerMillion: 17,
    outputCentsPerMillion: 36,
  }),
});

function intakeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function validateGroqPricing(pricing) {
  if (!pricing
    || !Number.isSafeInteger(pricing.inputCentsPerMillion)
    || pricing.inputCentsPerMillion <= 0
    || !Number.isSafeInteger(pricing.outputCentsPerMillion)
    || pricing.outputCentsPerMillion <= 0) {
    throw intakeError("AI_PROVIDER_CONFIG", "The configured Groq model pricing is invalid.");
  }
  return pricing;
}

function pricingForModel(model) {
  const pricing = GROQ_MODEL_PRICING[model];
  if (!pricing) {
    throw intakeError("AI_MODEL_ACCESS", "The configured intake model has no verified Groq pricing.");
  }
  return validateGroqPricing(pricing);
}

function unitsToUsd(units) {
  const whole = units / USD_SCALE;
  const fraction = (units % USD_SCALE).toString().padStart(8, "0");
  return `${whole}.${fraction}`;
}

function usdToUnits(value) {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(String(value));
  if (!match) throw intakeError("BUDGET_UNAVAILABLE", "The budget ledger contains an invalid amount.");
  return BigInt(match[1]) * USD_SCALE
    + BigInt((match[2] || "").padEnd(8, "0") || "0");
}

function unitsToNumber(units) {
  return Number(unitsToUsd(units));
}

function budgetUnavailable() {
  return intakeError("BUDGET_UNAVAILABLE", "The AI intake budget ledger is unavailable.");
}

function budgetExceeded() {
  return intakeError("DAILY_INTAKE_LIMIT", "The daily AI intake budget is exhausted.");
}

function assertTokenLimits(inputTokens, completionTokens) {
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 1 || inputTokens > MAX_INPUT_TOKENS
    || !Number.isSafeInteger(completionTokens) || completionTokens < 1
    || completionTokens > MAX_COMPLETION_TOKENS) {
    throw intakeError("AI_REQUEST_TOO_LARGE", "The intake request exceeded the configured token limits.");
  }
}

function calculateCostUnits(model, promptTokens, completionTokens) {
  const pricing = pricingForModel(model);
  return BigInt(promptTokens) * BigInt(pricing.inputCentsPerMillion)
    + BigInt(completionTokens) * BigInt(pricing.outputCentsPerMillion);
}

function currentUtcDate(now) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw intakeError("BUDGET_UNAVAILABLE", "The intake budget date is invalid.");
  }
  return now.toISOString().slice(0, 10);
}

function summary(spentUnits, reservedUnits) {
  return {
    currency: "USD",
    spentUsd: unitsToNumber(spentUnits),
    reservedUsd: unitsToNumber(reservedUnits),
    dailyLimitUsd: DAILY_INTAKE_BUDGET_USD,
  };
}

export function getIntakeReservationCost(model, inputTokens = MAX_INPUT_TOKENS, completionTokens = MAX_COMPLETION_TOKENS) {
  assertTokenLimits(inputTokens, completionTokens);
  return unitsToUsd(calculateCostUnits(model, inputTokens, completionTokens));
}

export function getInputTokenUpperBound(serializedRequestBody) {
  if (typeof serializedRequestBody !== "string") {
    throw intakeError("AI_REQUEST_TOO_LARGE", "The intake request could not be bounded.");
  }
  return Math.ceil(Buffer.byteLength(serializedRequestBody, "utf8") * 1.25 + INPUT_TOKEN_SAFETY_OVERHEAD);
}

export async function reserveIntakeBudget(
  { provider, model, maxInputTokens, maxCompletionTokens = MAX_COMPLETION_TOKENS },
  { now = new Date() } = {},
) {
  if (provider !== "groq") {
    throw intakeError("AI_PROVIDER_CONFIG", "The configured intake provider has no supported budget pricing.");
  }

  assertTokenLimits(maxInputTokens, maxCompletionTokens);
  const amount = getIntakeReservationCost(model, maxInputTokens, maxCompletionTokens);
  const day = currentUtcDate(now);
  const reservationId = randomUUID();

  try {
    return await prisma.$transaction(async (transaction) => {
      const rows = await transaction.$queryRaw`
        INSERT INTO "IntakeBudgetDaily" ("utcDate", "reservedUsd", "spentUsd", "updatedAt")
        SELECT ${day}::date, ${amount}::numeric, 0, NOW()
        WHERE ${amount}::numeric <= ${DAILY_INTAKE_BUDGET_DECIMAL}::numeric
        ON CONFLICT ("utcDate") DO UPDATE
        SET "reservedUsd" = "IntakeBudgetDaily"."reservedUsd" + EXCLUDED."reservedUsd",
            "updatedAt" = NOW()
        WHERE "IntakeBudgetDaily"."reservedUsd"
            + "IntakeBudgetDaily"."spentUsd"
            + EXCLUDED."reservedUsd" <= ${DAILY_INTAKE_BUDGET_DECIMAL}::numeric
        RETURNING "spentUsd"::text AS "spentUsd",
                  "reservedUsd"::text AS "reservedUsd"
      `;
      if (rows.length === 0) throw budgetExceeded();

      await transaction.$executeRaw`
        INSERT INTO "IntakeBudgetReservation"
          ("id", "utcDate", "provider", "model", "reservedUsd", "maxInputTokens",
           "maxCompletionTokens", "status", "createdAt")
        VALUES
          (${reservationId}::uuid, ${day}::date, ${provider}, ${model},
           ${amount}::numeric, ${maxInputTokens}, ${maxCompletionTokens}, 'RESERVED', NOW())
      `;

      const spentUnits = usdToUnits(rows[0].spentUsd);
      const reservedUnits = usdToUnits(rows[0].reservedUsd);
      return {
        id: reservationId,
        provider,
        model,
        maxInputTokens,
        maxCompletionTokens,
        reservationAmountUsd: Number(amount),
        status: "RESERVED",
        ...summary(spentUnits, reservedUnits),
      };
    });
  } catch (error) {
    if (error.code === "DAILY_INTAKE_LIMIT") throw error;
    if (error.code === "AI_MODEL_ACCESS" || error.code === "AI_PROVIDER_CONFIG"
      || error.code === "AI_REQUEST_TOO_LARGE") throw error;
    throw budgetUnavailable();
  }
}

export async function markIntakeBudgetUnknown(reservationId) {
  try {
    await prisma.$executeRaw`
      UPDATE "IntakeBudgetReservation"
      SET "status" = 'UNKNOWN'
      WHERE "id" = ${reservationId}::uuid AND "status" = 'RESERVED'
    `;
  } catch {
    throw budgetUnavailable();
  }
}

export async function settleIntakeBudget(reservationId, usage) {
  const promptTokens = usage?.promptTokens;
  const completionTokens = usage?.completionTokens;
  if (!Number.isSafeInteger(promptTokens) || promptTokens < 0
    || !Number.isSafeInteger(completionTokens) || completionTokens < 0) {
    await markIntakeBudgetUnknown(reservationId);
    return null;
  }

  try {
    return await prisma.$transaction(async (transaction) => {
      const rows = await transaction.$queryRaw`
        SELECT reservation."utcDate"::text AS "utcDate",
               reservation."reservedUsd"::text AS "reservedUsd",
               reservation."maxInputTokens",
               reservation."maxCompletionTokens",
               reservation."status",
               reservation."provider",
               reservation."model",
               reservation."actualUsd"::text AS "actualUsd",
               reservation."overageUsd"::text AS "overageUsd",
               reservation."tokenLimitExceeded",
               daily."spentUsd"::text AS "spentUsd",
               daily."reservedUsd"::text AS "dailyReservedUsd"
        FROM "IntakeBudgetReservation" AS reservation
        JOIN "IntakeBudgetDaily" AS daily USING ("utcDate")
        WHERE reservation."id" = ${reservationId}::uuid
        FOR UPDATE OF reservation, daily
      `;
      const reservation = rows[0];
      if (!reservation) throw budgetUnavailable();

      const currentSpentUnits = usdToUnits(reservation.spentUsd);
      const currentReservedUnits = usdToUnits(reservation.dailyReservedUsd);
      if (reservation.status === "SETTLED" || reservation.status === "OVERRUN") {
        return {
          ...summary(currentSpentUnits, currentReservedUnits),
          status: reservation.status,
          actualUsd: Number(reservation.actualUsd),
          overageUsd: Number(reservation.overageUsd),
          tokenLimitExceeded: reservation.tokenLimitExceeded,
          alreadySettled: true,
        };
      }
      if (reservation.status !== "RESERVED" && reservation.status !== "UNKNOWN") {
        throw budgetUnavailable();
      }
      if (reservation.provider !== "groq") throw budgetUnavailable();

      const actualUnits = calculateCostUnits(reservation.model, promptTokens, completionTokens);
      const reservedUnits = usdToUnits(reservation.reservedUsd);
      const overageUnits = actualUnits > reservedUnits ? actualUnits - reservedUnits : 0n;
      const tokenLimitExceeded = promptTokens > reservation.maxInputTokens
        || completionTokens > reservation.maxCompletionTokens;
      const status = overageUnits > 0n || tokenLimitExceeded ? "OVERRUN" : "SETTLED";
      const actualAmount = unitsToUsd(actualUnits);
      const overageAmount = unitsToUsd(overageUnits);

      const dailyUpdated = await transaction.$executeRaw`
        UPDATE "IntakeBudgetDaily"
        SET "reservedUsd" = GREATEST("reservedUsd" - ${reservation.reservedUsd}::numeric, 0),
            "spentUsd" = "spentUsd" + ${actualAmount}::numeric,
            "updatedAt" = NOW()
        WHERE "utcDate" = ${reservation.utcDate}::date
      `;
      if (dailyUpdated !== 1) throw budgetUnavailable();

      const reservationUpdated = await transaction.$executeRaw`
        UPDATE "IntakeBudgetReservation"
        SET "actualUsd" = ${actualAmount}::numeric,
            "overageUsd" = ${overageAmount}::numeric,
            "promptTokens" = ${promptTokens},
            "completionTokens" = ${completionTokens},
            "tokenLimitExceeded" = ${tokenLimitExceeded},
            "status" = ${status},
            "settledAt" = NOW()
        WHERE "id" = ${reservationId}::uuid AND "status" IN ('RESERVED', 'UNKNOWN')
      `;
      if (reservationUpdated !== 1) throw budgetUnavailable();

      return {
        ...summary(currentSpentUnits + actualUnits, currentReservedUnits - reservedUnits),
        status,
        actualUsd: Number(actualAmount),
        overageUsd: Number(overageAmount),
        tokenLimitExceeded,
        alreadySettled: false,
      };
    });
  } catch (error) {
    if (error.code === "BUDGET_UNAVAILABLE") throw error;
    if (error.code === "AI_MODEL_ACCESS" || error.code === "AI_PROVIDER_CONFIG") throw error;
    throw budgetUnavailable();
  }
}
