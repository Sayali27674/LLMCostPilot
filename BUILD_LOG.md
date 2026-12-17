# Build Log

## Day 1 - 2026-12-15
**Hours worked:** Not recorded.

**Shipped today:** React and Express foundations, professional landing page, workload calculator, add/remove/reset controls, localStorage persistence, basic validation, application routes, health endpoint, Prisma schema, documentation, and test setup.

**Learned:** Project scaffolding, React Router, Express middleware, browser localStorage, and initial Prisma schema design.

**Stuck on:** Initial Vite dependency resolution and low free space on the C drive; resolved by pinning compatible Vite packages and using a D drive npm cache.

**Tomorrow:** Review workload input, verify model catalogue and official model pricing sources, and create backend workload validation.

## Day 2 - 2026-12-16
**Hours worked:** Not recorded.

**Shipped today:** Added an official-source model catalogue for OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq, and Together; model and provider API routes; Zod workload validation; Axios catalogue loading and validation submission in the calculator; Prisma Model schema and environment template; API and UI tests; pricing, model-tier, and setup documentation.

**Learned:** How to keep provider pricing metadata separate from API validation, use Zod to validate request bodies, and report provider pricing limitations without inventing rates.

**Stuck on:** No usable PostgreSQL URL was available, so the schema was validated and the Prisma client generated, but no database connection or migration was run.

**Tomorrow:** Define deterministic cost-engine inputs, pricing assumptions, and focused unit tests before implementing estimates.

## Day 3 - 2026-12-16
**Hours worked:** Not recorded.

**Shipped today:** Added the deterministic server-side cost engine, `/api/cost/calculate`, baseline and optimization strategies, model downgrade, caching, routing, committed-capacity assumptions, unavailable-pricing handling, and preliminary cost results UI.

**Learned:** Sequential optimization is more defensible than adding independent savings percentages because strategies can overlap.

**Stuck on:** Verified batch pricing and cache-write rates were unavailable in the public catalogue, so these strategies remain explicitly unavailable.

**Tomorrow:** Build plain-English workload intake and complete the results dashboard.

## Day 4 - 2026-12-17
**Hours worked:** Not recorded.

**Shipped today:** Added server-only AI workload extraction, Zod extraction validation, source metadata, plain-English and manual fallback UI, extraction review confirmation, per-IP rate limiting, an estimated $5 daily AI-spend guard, a complete results dashboard with Recharts, per-workload breakdown, top-three model comparison, business messaging, copy, print, edit, recalculate, and new-analysis actions.

**Learned:** AI should extract and label workload facts only; deterministic pricing, savings, chart values, and business thresholds must remain separate server-side calculations.

**Stuck on:** Provider usage reporting and verified batch/cache-write pricing were not available, so the daily guard uses an operator-configured estimated cost and batch/cache-write savings remain unavailable.

**Tomorrow:** Add database report persistence and public report hosting.

## Day 5 - YYYY-MM-DD
**Hours worked:** Not recorded.

**Shipped today:** 

**Learned:** 

**Stuck on:** 

**Tomorrow:** 

## Day 6 - YYYY-MM-DD
**Hours worked:** Not recorded.

**Shipped today:** 

**Learned:** 

**Stuck on:** 

**Tomorrow:** 
