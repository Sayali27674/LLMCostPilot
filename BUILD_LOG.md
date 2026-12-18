# Build Log

## Phase 1 — Project Foundation
**Date:** 2026-12-15

**Hours worked:** Not recorded.

**Shipped today:** React and Express foundations, professional landing page, workload calculator, add/remove/reset controls, localStorage persistence, basic validation, application routes, health endpoint, Prisma schema, documentation, and test setup.

**Learned:** Project scaffolding, React Router, Express middleware, browser localStorage, and initial Prisma schema design.

**Stuck on:** Initial Vite dependency resolution and low free space on the C drive; resolved by pinning compatible Vite packages and using a D drive npm cache.

**Next Phase** Review workload input, verify model catalogue and official model pricing sources, and create backend workload validation.

## Phase 2 — Model Catalogue and Pricing
**Date:** 2026-12-16

**Hours worked:** Not recorded.

**Shipped today:** Added an official-source model catalogue for OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq, and Together; model and provider API routes; Zod workload validation; Axios catalogue loading and validation submission in the calculator; Prisma Model schema and environment template; API and UI tests; pricing, model-tier, and setup documentation.

**Learned:** How to keep provider pricing metadata separate from API validation, use Zod to validate request bodies, and report provider pricing limitations without inventing rates.

**Stuck on:** No usable PostgreSQL URL was available, so the schema was validated and the Prisma client generated, but no database connection or migration was run.

**Next Phase:** Define deterministic cost-engine inputs, pricing assumptions, and focused unit tests before implementing estimates.

## Phase 3 — Deterministic Cost Engine
**Date:** 2026-12-16

**Hours worked:** Not recorded.

**Shipped today:** Added the deterministic server-side cost engine, `/api/cost/calculate`, baseline and optimization strategies, model downgrade, caching, routing, committed-capacity assumptions, unavailable-pricing handling, and preliminary cost results UI.

**Learned:** Sequential optimization is more defensible than adding independent savings percentages because strategies can overlap.

**Stuck on:** Verified batch pricing and cache-write rates were unavailable in the public catalogue, so these strategies remain explicitly unavailable.

**Next Phase:** Build plain-English workload intake and complete the results dashboard.

## Phase 4 — AI Intake and Results Dashboard
**Date:** 2026-12-17

**Hours worked:** Not recorded.

**Shipped today:** Added server-only AI workload extraction, Zod extraction validation, source metadata, plain-English and manual fallback UI, extraction review confirmation, per-IP rate limiting, an estimated $5 daily AI-spend guard, a complete results dashboard with Recharts, per-workload breakdown, top-three model comparison, business messaging, copy, print, edit, recalculate, and new-analysis actions.

**Learned:** AI should extract and label workload facts only; deterministic pricing, savings, chart values, and business thresholds must remain separate server-side calculations.

**Stuck on:** Provider usage reporting and verified batch/cache-write pricing were not available, so the daily guard uses an operator-configured estimated cost and batch/cache-write savings remain unavailable.

**Next Phase:** Add database report persistence and public report hosting.

## Phase 5 — Report Persistence, Lead Capture, and Sharing
**Date:** 2026-12-18

**Hours worked:** Not recorded.

**Shipped today:** Added additive persistence for deterministic reports, random public report links, a sanitized public report API and crawler metadata, a privacy-safe Open Graph image, validated and rate-limited optional lead capture, and an optional Resend email adapter that does not block lead storage. Added frontend report/share/lead flows and backend/frontend tests.

**Learned:** Public report serialization must be an explicit allowlist, and optional email delivery should be isolated from report and lead persistence.

**Stuck on:** PostgreSQL was unreachable, so the additive migration was reviewed but not applied. Database-backed runtime behavior remains unverified in this environment.

**Next Phase:** Verify against a reachable PostgreSQL instance and configure production email/CORS settings before deployment.

## Phase 6 — Testing, Security, Deployment, and Final Documentation
**Hours worked:** Not recorded.

**Shipped today:** 

**Learned:** 

**Stuck on:** 

**Next Phase:**
