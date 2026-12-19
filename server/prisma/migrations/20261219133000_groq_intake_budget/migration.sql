CREATE TABLE "IntakeBudgetDaily" (
  "utcDate" DATE NOT NULL,
  "reservedUsd" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  "spentUsd" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "IntakeBudgetDaily_pkey" PRIMARY KEY ("utcDate"),
  CONSTRAINT "IntakeBudgetDaily_reservedUsd_nonnegative_check" CHECK ("reservedUsd" >= 0),
  CONSTRAINT "IntakeBudgetDaily_spentUsd_nonnegative_check" CHECK ("spentUsd" >= 0)
);

CREATE TABLE "IntakeBudgetReservation" (
  "id" UUID NOT NULL,
  "utcDate" DATE NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "reservedUsd" DECIMAL(20, 8) NOT NULL,
  "maxInputTokens" INTEGER NOT NULL,
  "maxCompletionTokens" INTEGER NOT NULL,
  "actualUsd" DECIMAL(20, 8),
  "overageUsd" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  "promptTokens" BIGINT,
  "completionTokens" BIGINT,
  "tokenLimitExceeded" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" TEXT NOT NULL DEFAULT 'RESERVED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settledAt" TIMESTAMP(3),

  CONSTRAINT "IntakeBudgetReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "IntakeBudgetReservation_reservedUsd_nonnegative_check"
    CHECK ("reservedUsd" >= 0),
  CONSTRAINT "IntakeBudgetReservation_actualUsd_nonnegative_check"
    CHECK ("actualUsd" IS NULL OR "actualUsd" >= 0),
  CONSTRAINT "IntakeBudgetReservation_overageUsd_nonnegative_check"
    CHECK ("overageUsd" >= 0),
  CONSTRAINT "IntakeBudgetReservation_token_limits_check"
    CHECK ("maxInputTokens" > 0 AND "maxCompletionTokens" > 0),
  CONSTRAINT "IntakeBudgetReservation_promptTokens_nonnegative_check"
    CHECK ("promptTokens" IS NULL OR "promptTokens" >= 0),
  CONSTRAINT "IntakeBudgetReservation_completionTokens_nonnegative_check"
    CHECK ("completionTokens" IS NULL OR "completionTokens" >= 0),
  CONSTRAINT "IntakeBudgetReservation_status_check"
    CHECK ("status" IN ('RESERVED', 'UNKNOWN', 'SETTLED', 'OVERRUN')),
  CONSTRAINT "IntakeBudgetReservation_utcDate_fkey"
    FOREIGN KEY ("utcDate") REFERENCES "IntakeBudgetDaily"("utcDate")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "IntakeBudgetReservation_utcDate_status_idx"
  ON "IntakeBudgetReservation"("utcDate", "status");
