
## Day 1 — 2026-12-15

**Hours worked:** Not recorded.

**Shipped today:** React and Express foundations, professional landing page, workload calculator, add/remove/reset controls, localStorage persistence, basic validation, application routes, health endpoint, Prisma schema, documentation, and test setup.

**Learned:** Project scaffolding, React Router, Express middleware, browser localStorage, and initial Prisma schema design.

**Stuck on:** Initial Vite dependency resolution and low free space on the C drive; resolved by pinning compatible Vite packages and using a D drive npm cache.

**Tomorrow:** Review workload input, verify model catalogue and official model pricing sources, and create backend workload validation.

## Day 2 — 2026-12-16

**Hours worked:** Not recorded.

**Shipped today:** Added an official-source model catalogue for OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq, and Together; model and provider API routes; Zod workload validation; Axios catalogue loading and validation submission in the calculator; Prisma Model schema and environment template; API and UI tests; pricing, model-tier, and setup documentation.

**Learned:** How to keep provider pricing metadata separate from API validation, use Zod to validate request bodies, and report provider pricing limitations without inventing rates.

**Stuck on:** No usable PostgreSQL URL was available, so the schema was validated and the Prisma client generated, but no database connection or migration was run.

**Tomorrow:** Define deterministic cost-engine inputs, pricing assumptions, and focused unit tests before implementing estimates.

## Day 2 — 2026-12-16

**Hours worked:** Not recorded.

**Shipped today:** Added the deterministic server-side cost engine, `/api/cost/calculate`, baseline and optimization strategies, model downgrade, caching, routing, committed-capacity assumptions, unavailable-pricing handling, and preliminary cost results UI.

**Learned:** Sequential optimization is more defensible than adding independent savings percentages because strategies can overlap and double-count savings.

**Stuck on:** Verified batch pricing and cache-write rates were unavailable in the public catalogue, so these strategies remain explicitly unavailable.

**Tomorrow:** Implement plain-English workload intake, structured extraction validation, and the results dashboard.

## Day 3 — 2026-12-17

**Hours worked:** Not recorded.

**Shipped today:** Added server-only AI workload extraction, Zod extraction validation, source metadata, plain-English and manual fallback UI, extraction review and confirmation, per-IP rate limiting, an estimated $5 daily AI-spend guard, and a complete results dashboard with Recharts. Added per-workload breakdown, top-three model comparison, business messaging, copy, print, edit, recalculate, and new-analysis actions.

**Learned:** AI should extract and label workload facts only; deterministic pricing, savings, chart values, and business thresholds must remain separate server-side calculations.

**Stuck on:** Provider usage reporting and verified batch/cache-write pricing were not available, so the daily guard uses an operator-configured estimated cost and batch/cache-write savings remain unavailable.

**Tomorrow:** Add database-backed report persistence, public report links, and optional lead capture.

## Day 4 — 2026-12-18

**Hours worked:** Not recorded.

**Shipped today:** Added additive persistence for deterministic reports, random public report links, a sanitized public report API and crawler metadata, a privacy-safe Open Graph image, validated and rate-limited optional lead capture, and an optional Resend email adapter that does not block lead storage. Added frontend report/share/lead flows and backend/frontend tests.

Also completed security and deployment-readiness improvements: GitHub Actions CI configuration, Node 22 workflow, frontend lint/tests/build, backend tests, Prisma validation and client generation, Helmet security headers, safer malformed-request and not-found responses, and a regression fix for `/api/workloads/estimate` route registration.

Improved frontend performance and accessibility through lazy-loaded report routes and Recharts, chart text alternatives, keyboard focus styling, reduced-motion support, and mobile navigation. Updated GTM, unit economics, customer conversation status, landing copy, metrics, and retrospective documentation.

**Learned:** Public report serialization must be an explicit allowlist, optional email delivery should be isolated from report and lead persistence, and code splitting improves initial route loading without reducing total application JavaScript.

**Stuck on:** PostgreSQL was initially unreachable, so database-backed runtime behavior required further verification. No public deployment or Lighthouse run was completed; hosting credentials and an authorized production target were unavailable. Customer conversations remained pending. The GitHub Actions workflow was locally checked but had not yet been verified through a remote GitHub Actions run.

**Tomorrow:** Review the Groq intake provider integration and persistent daily-budget ledger, verify the additive migration against an isolated PostgreSQL database, and complete the remaining deployment and testing checks.

## Day 5 — 2026-12-19

**Hours worked:** Not recorded.

**Shipped today:** Integrated Groq for structured plain-English workload extraction using the OpenAI-compatible API endpoint. Added strict JSON-schema extraction validation, Zod validation, safe manual fallback, retry and timeout handling, and a PostgreSQL-backed daily budget ledger.

Added `intakeBudgetService.js`, the additive migration `20261219133000_groq_intake_budget`, and corresponding budget-ledger tests. Improved reservation calculations using integer-unit monetary arithmetic, enforced maximum input and completion token limits, added settlement idempotency, and implemented explicit overage recording through `OVERRUN` and `overageUsd`.

Verified 114 backend unit tests across eight test files. Verified the four migrations against the isolated PostgreSQL 18 test database, including the new intake-budget tables. Three PostgreSQL integration checks passed: database and migration verification, first reservation creation, and reservation-cost precision.

**Learned:** Persistent budget reservations require atomic database operations, conservative token-limit assumptions, idempotent settlement, and explicit handling of uncertain provider requests. Mocked tests and real PostgreSQL integration tests provide different levels of confidence and must be reported separately.

**Stuck on:** The remaining PostgreSQL integration objectives were not all executed. No live Groq request was made because an authorized provider request was not available. The new migration remains unapplied to production. The $5 daily limit is an application-side reservation guard, not a guaranteed provider billing ceiling. Hardcoded Groq pricing requires maintenance, and stale `UNKNOWN` reservations need reconciliation.

**Tomorrow:** Review and back up the intended production database, obtain authorization for Groq credentials, apply the additive migration through the normal deployment workflow, and perform an authorized live intake verification. Complete remaining PostgreSQL integration checks and deployment/Lighthouse verification separately.

## Day 6 — 2026-12-20

**Hours worked:** Not recorded.

**Shipped today:** Completed the final security, testing, deployment, and documentation updates for Meterline. Applied a narrowly scoped dependency override to address reported npm security advisories and verified that `npm audit` reported zero vulnerabilities. Completed Prisma schema validation and reviewed the migration recovery process.

Deployed the backend to Render and connected it to the hosted PostgreSQL database. Successfully verified the backend health endpoint and model catalogue API. Configured the Vercel frontend with the deployed backend API URL and updated the backend CORS configuration to allow the deployed frontend origin.

Updated the README to document deployment instructions, environment variables, architecture, project trade-offs, and the current email integration limitation. Clarified that Resend's test sender is restricted to the verified account email and that mocked email behaviour is used in automated tests rather than representing successful external email delivery.

**Learned:** Production deployment requires correct environment variables, database migration status, CORS configuration, and independent verification of backend and frontend endpoints. Security audit results and mocked email tests should be reported separately from live production behaviour.

**Stuck on:** Resend's test sender cannot deliver emails to arbitrary external recipients without a verified custom domain. A paid custom domain was not available for this assignment, so external email delivery remains restricted. Lighthouse scores and real external email delivery were not claimed as verified.

**Tomorrow:** Perform final end-to-end testing of the deployed application, verify the frontend-to-backend integration, run Lighthouse audits on the public URL, and review all submission requirements before sharing the project with Credex.