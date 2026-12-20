-- NO-OP MIGRATION: Budget columns already created in migration 20261219133000_groq_intake_budget
--
-- CONTEXT:
-- Migration 20261219133000_groq_intake_budget (2026-12-19) created the IntakeBudgetReservation table
-- with all required columns:
--   - maxInputTokens (INTEGER NOT NULL)
--   - maxCompletionTokens (INTEGER NOT NULL)
--   - overageUsd (DECIMAL(20, 8) NOT NULL DEFAULT 0)
--   - tokenLimitExceeded (BOOLEAN NOT NULL DEFAULT FALSE)
--
-- This migration was initially created to add "missing" columns, but inspection confirmed:
-- 1. All four columns already exist (created by migration 20261219133000)
-- 2. All constraints already exist (created by migration 20261219133000)
-- 3. The schema.prisma is accurate and matches the database state
--
-- This migration is marked as a no-op for audit and deployment continuity.
-- No database modifications are needed or performed.

SELECT 1;
