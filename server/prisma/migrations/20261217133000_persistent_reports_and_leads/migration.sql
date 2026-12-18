ALTER TABLE "Report"
  ADD COLUMN "currentMonthlyCost" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  ADD COLUMN "optimizedMonthlyCost" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  ADD COLUMN "monthlySavings" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  ADD COLUMN "annualSavings" DECIMAL(20, 8) NOT NULL DEFAULT 0,
  ADD COLUMN "resultData" JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "Lead"
  ADD COLUMN "jobRole" TEXT,
  ADD COLUMN "monthlySpendBand" TEXT,
  ADD COLUMN "privacyAcknowledged" BOOLEAN NOT NULL DEFAULT false;
