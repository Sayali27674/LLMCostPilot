-- Add missing columns to IntakeBudgetReservation table
-- These columns were defined in the initial schema but not created in the database
-- Table is currently empty, so we can add NOT NULL columns with appropriate defaults

ALTER TABLE "IntakeBudgetReservation" 
ADD COLUMN "maxInputTokens" INTEGER NOT NULL DEFAULT 2000;

ALTER TABLE "IntakeBudgetReservation" 
ADD COLUMN "maxCompletionTokens" INTEGER NOT NULL DEFAULT 2000;

ALTER TABLE "IntakeBudgetReservation" 
ADD COLUMN "overageUsd" DECIMAL(20, 8) NOT NULL DEFAULT 0;

ALTER TABLE "IntakeBudgetReservation" 
ADD COLUMN "tokenLimitExceeded" BOOLEAN NOT NULL DEFAULT FALSE;

-- Add constraints for the new columns to match original schema
ALTER TABLE "IntakeBudgetReservation"
ADD CONSTRAINT "IntakeBudgetReservation_token_limits_check"
CHECK ("maxInputTokens" > 0 AND "maxCompletionTokens" > 0);

ALTER TABLE "IntakeBudgetReservation"
ADD CONSTRAINT "IntakeBudgetReservation_overageUsd_nonnegative_check"
CHECK ("overageUsd" >= 0);
