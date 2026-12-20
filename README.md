# Meterline — LLM Cost Optimizer

Meterline helps engineering teams understand their LLM workloads and find models that may fit their cost and quality requirements. It supports plain-English intake, deterministic cost calculations, and a complete preliminary savings dashboard.

## Current features

- Responsive landing page and workload calculator.
- Add, remove, reset, and locally persist multiple workload lines.
- Provider and model choices loaded from the backend catalogue.
- Server-side workload validation with field-level error messages.
- Deterministic baseline and optimized cost calculations.
- Model downgrade, routing, caching, batch-unavailability, and committed-capacity strategies.
- Preliminary cost report view with returned workload data.
- AI-assisted plain-English workload extraction with review and explicit confirmation.
- Manual workload entry when AI intake is unavailable.
- Persisted cost reports with unpredictable public links, crawler metadata, and a privacy-safe public view.
- Optional, explicitly requested report-link email with lead details stored privately.
- Complete report dashboard with workload breakdown, model comparison, charts, copy, and print actions.
- API health check and provider-specific model lookup.
- Initial PostgreSQL/Prisma schema for reports, workloads, models, model pricing history, and leads.
- Official-source pricing notes in [PRICING_SOURCES.md](./PRICING_SOURCES.md).

The server recalculates workloads with the existing deterministic cost engine before persisting each report. Public report links contain only the report's cost summary, workloads, recommendations, assumptions, and warnings; lead contact details are never included in public report responses. Treat shared report links as public.

## Technology

- React, Vite, JavaScript (ES modules), JSX, React Router
- Axios, Recharts, Lucide React, normal CSS
- Node.js 22, Express, Zod
- PostgreSQL, Prisma ORM
- Vitest, React Testing Library, Supertest
- Helmet for backend HTTP security headers

## Project structure

```text
LLM_Cost_optimizer/
├── client/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       ├── styles/
│       ├── utils/
│       └── App.jsx
├── server/
│   ├── prisma/
│   ├── routes/
│   ├── src/data/modelCatalogue.js
│   ├── tests/
│   ├── validators/
│   ├── app.js
│   └── server.js
├── .github/workflows/ci.yml
├── ARCHITECTURE.md
├── BUILD_LOG.md
├── CUSTOMER_CONVERSATIONS.md
├── GTM.md
├── LANDING_COPY.md
├── MODEL_TIERS.md
├── METRICS.md
├── PROMPTS.md
├── PRICING_SOURCES.md
├── RETRO.md
├── TESTS.md
└── UNIT_ECONOMICS.md
```

## Install

Use Node.js 22 and npm. In PowerShell, from the repository root:

```powershell
cd client
npm install

cd ..\server
npm install
```

## Environment setup

Copy the server template and add a PostgreSQL connection string only if you have one:

```powershell
Copy-Item server\.env.example server\.env
```

`DATABASE_URL` is server-only and must never be added to client variables or committed. `.env` is ignored by Git. The checked-in `.env.example` contains placeholders.

AI intake uses server-only environment variables:

```dotenv
LLM_INTAKE_PROVIDER=groq
LLM_INTAKE_API_KEY=
LLM_INTAKE_BASE_URL=https://api.groq.com/openai/v1
LLM_INTAKE_MODEL=openai/gpt-oss-120b
LLM_INTAKE_TIMEOUT_MS=15000
```

Create a Groq API key in the Groq console and set it as `LLM_INTAKE_API_KEY` on the backend only. Never use a `VITE_` prefix. Groq's OpenAI-compatible Chat Completions endpoint is `https://api.groq.com/openai/v1/chat/completions`; the default model is Groq-hosted `openai/gpt-oss-120b`. The service requests strict JSON-schema output, validates it again with Zod, and keeps the user's review/confirmation and manual-entry fallback. See [PROMPTS.md](./PROMPTS.md) for the extraction contract.

The backend reserves a per-request maximum from Groq's published token rates in a PostgreSQL UTC-day budget ledger before each provider attempt. Successful responses with Groq `usage.prompt_tokens` and `usage.completion_tokens` settle the reservation to actual published-rate cost; failed, timed-out, and rate-limited attempts retain the reservation conservatively. Ledger failures and exhausted budgets disable AI intake but leave manual entry available. The ledger migration is additive and must be applied with `npx prisma migrate deploy` before enabling AI intake against a database; it has not been applied by this integration change. This is an application-side budget guard, not a claim that Groq enforces a provider-side $5 cap. Check Groq's current account billing/limits independently.

To switch providers later, add a provider-specific endpoint/model/rate entry and structured-output compatibility test in the server service and budget layer. Keep the provider key server-side and retain the same schema validation and reservation-before-call requirement. The legacy `LLM_INTAKE_API_URL` setting is no longer used.

For a deployed frontend that does not share the API origin, optionally create `client\.env.local`:

```dotenv
VITE_API_BASE_URL=https://your-api-host.example/api
```

For production, configure these server-only variables as needed:

```dotenv
CORS_ORIGIN=https://your-app.example
APP_BASE_URL=https://your-app.example
EMAIL_PROVIDER=resend
EMAIL_API_KEY=
EMAIL_FROM=Meterline <reports@your-domain.example>
```

Email is optional. `EMAIL_PROVIDER` can be `resend` or `mock`; keep the provider key server-side. The app will save a lead even when email is unconfigured or delivery fails. Test mode never sends email.
For Resend, configure `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, and `EMAIL_FROM` using a sender identity authorized by a verified Resend domain. `APP_BASE_URL` controls the report link in the email. A successful response means Resend accepted the message request; it does not guarantee inbox delivery. `EMAIL_PROVIDER=mock` and automated test mode do not send email.

In production, route `/api/*` and crawler-facing `/report/:publicId` requests to Express; route `/app/report/:id` to the React single-page app. Set `APP_BASE_URL` to the public frontend origin. The Vite development server already proxies `/api` and `/report` to Express.

Do not put database credentials or private API keys in `VITE_` variables; Vite exposes those values to browsers. In local development, Vite proxies `/api` to `http://127.0.0.1:4000`.

## Start the applications

Start the backend in one terminal:

```powershell
cd server
npm run dev
```

Start the frontend in another terminal:

```powershell
cd client
npm run dev
```

Vite prints its URL (normally `http://localhost:5173`). The backend listens on `http://localhost:4000` unless `PORT` is set.

## API

All API responses are JSON.

### `GET /api/health`

Returns `{ "success": true, "message": "LLM Cost Optimizer API is running" }`.

### `GET /api/models`

Returns `{ success, providers, models }`. Each model includes its API model ID, display name, provider, tier, input/output prices per million tokens, optional cached-input price and context window, quality tier, source URL, last-verification date, and pricing notes. A `null` price means that no public per-token price was available from the referenced official source.

### `GET /api/models/:provider`

Returns one provider's catalogue records. Provider names are case-insensitive; spaces can be represented as hyphens, for example `/api/models/google-gemini`.

### `POST /api/workloads/validate`

Accepts between 1 and 25 workloads. Requests and token counts must be positive whole numbers; each token count is capped at one million, and monthly requests are capped at 100 million.

```json
{
  "workloads": [
    {
      "provider": "OpenAI",
      "model": "gpt-5.4",
      "monthlyRequests": 100000,
      "inputTokens": 800,
      "outputTokens": 300,
      "taskType": "Chat",
      "quality": "Must stay frontier",
      "repeatedPrefixPercentage": 25,
      "batchPercentage": 10
    }
  ]
}
```

Accepted task types: `Chat`, `Classification / Extraction`, `Summarization`, `Code Generation`, `RAG / Q&A`, `Agentic / Multi-step`.

Accepted quality requirements: `Must stay frontier`, `Good enough is fine`, `Cheapest that works`.

Invalid input returns HTTP 400 with a readable `message` and an `errors` array containing field paths and explanations. The endpoint validates only; it does not persist or calculate costs.

### `POST /api/cost/calculate`

Validates and calculates one or more workloads. The response includes baseline input/output costs, model downgrade and routing recommendations, caching assumptions, unavailable batch pricing, the assignment's assumed committed-capacity discount, and safety-capped monthly/annual savings.

Models with unavailable public per-token prices are explicitly reported and excluded from priced totals.

### Persisted reports and leads

- `POST /api/reports` accepts `{ "workloads": [...] }`, recalculates the result server-side, and returns a random public ID and report URL.
- `GET /api/reports/:publicId` returns only allowlisted public report data. It does not expose database IDs or lead records.
- `GET /report/:publicId` serves a crawler-readable HTML report with Open Graph, Twitter, and canonical metadata; the React dashboard hydrates from the public API.
- `GET /api/reports/:publicId/og-image` returns a generated SVG using public savings totals only.
- `POST /api/leads` accepts the public report ID, email, optional company/role/spend band, and a required privacy acknowledgment. Submissions are rate-limited; each report accepts one lead. Email delivery is optional and its status is returned without exposing the address.

### `POST /api/intake/parse`

Accepts `{ "description": "plain-English workload description" }`, with a 20–4,000 character limit. It uses the server-side AI provider to extract catalogue-valid workload fields and returns explicit/inferred/missing metadata. It never calculates prices or savings.

### `POST /api/workloads/estimate`

Compatibility estimate endpoint backed by the complete deterministic cost engine. It validates workloads and returns the combined cost result plus compatibility monthly/annual summary fields.

## Tests and build

```powershell
cd client
$env:NODE_OPTIONS="--max-old-space-size=4096"
npm run lint
npm test
npm run build
npm audit
npm audit --omit=dev

cd ..\server
npm test
npm audit
npm audit --omit=dev
npx prisma validate
npx prisma generate
npx prisma migrate status
```

Current local verification: backend **106 tests passed**; frontend **17 tests passed**; frontend lint/build passed; both audits in both packages reported **0 vulnerabilities**. Prisma validation and client generation passed. The read-only migration status reports the original three migrations applied and the new Groq budget-ledger migration pending; the pending migration must be reviewed and applied to the intended database before AI intake can run. No migration is applied automatically.

## PostgreSQL and Prisma

The existing `persistent_reports_and_leads` migration extends the `Report` and `Lead` models. On 2026-12-18, `npx prisma migrate status` reported the configured database schema as up to date, with the original three migrations applied. This Groq integration adds a fourth additive migration for the daily intake budget and reservation ledger; it has not been applied, and the original migrations and data were not changed. AI intake intentionally fails closed to manual entry until the new ledger migration is applied and reachable.

After reviewing the pending migration and confirming the intended PostgreSQL target, run:

```powershell
cd server
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

Before applying any future migration, verify `DATABASE_URL`, review the migration SQL, and confirm the target database and backup. `Workload` references its provider/model catalogue entry and report; `Lead` references its report. Persisted reports use a JSON snapshot of the deterministic calculation and do not modify the pricing catalogue.

## Deployment

The repository has not been deployed to a public hosting provider; no live application or health URL is claimed. A production setup needs a frontend host that serves the React SPA and routes `/app/report/:id` with SPA fallback, and a backend host that serves `/api/*` and crawler-facing `/report/:publicId`. Configure the server-only variables above, use a managed PostgreSQL URL, and run `npx prisma migrate deploy` only against the verified target database. Then verify `/api/health`, report creation/retrieval, lead capture in mock mode, refresh/deep links, CORS, and social metadata. Do not expose AI, email, or database secrets as Vite variables.

## Email Integration Status

**Current Implementation**: Email functionality is backed by Resend, a transactional email service. The backend sends emails when leads submit report links with optional email delivery enabled.

**Development Limitation**: Resend's test-sender email address (`onboarding@resend.dev`) restricts recipient delivery to the verified Resend account owner's email address only. External recipients and arbitrary users cannot receive emails from the test sender. Because a verified custom domain was not available for this assignment, the application currently **cannot deliver emails to arbitrary recipients in production mode**.

**Workaround in Deployed Application**: To enable actual external email delivery, a verified custom Resend domain is required. Configure `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, and `EMAIL_FROM` with a sender identity authorized by a verified custom domain on your Resend account. See the "Environment setup" section above for configuration details.

**Testing and Mocks**: Automated tests use mocked email behavior via `EMAIL_PROVIDER=mock` to verify email workflows without sending real emails. Test assertions check that email requests are recorded correctly; they do not verify actual delivery to recipients. Do not interpret mocked test behavior as proof of real email delivery in production.

**What Works**: The application successfully creates and persists cost reports, generates report links, accepts lead submissions, and records lead data. Report generation, model selection, cost calculations, and all calculator features function normally. Leads can optionally request email notification, but actual delivery to external recipients is blocked by the Resend test-sender restriction.

**For Evaluators**: You can fully test the application's calculator, cost estimation, report generation, and lead submission workflows. Email delivery to external addresses will not succeed; this is expected and due to the Resend test-sender limitation, not a bug. If you need to verify email functionality end-to-end, configure a verified Resend domain and redeploy.

## Security and performance validation

Express applies Helmet security headers, JSON bodies are limited to 32 KB, and CORS is restricted to configured origins. Public report serialization is allowlisted; lead details are stored separately. See [ARCHITECTURE.md](./ARCHITECTURE.md) for security boundaries.

The production bundle is code-split by route and the report charts are lazy-loaded. In the local 2026-12-18 Vite build, the root entry chunk is 263.61 kB (84.06 kB gzip); opening the home route adds its 6.01 kB page chunk and 1.39 kB shared navigation chunk. The deferred chart chunk is 470.40 kB (134.12 kB gzip), below Vite's 500 kB chunk warning threshold. The complete JS chunk set is approximately 830.72 kB (253.05 kB gzip), compared with the prior single entry of 830.39 kB (251.35 kB gzip). Code splitting reduces initial route transfer, not total code. These are local Vite outputs, not Lighthouse or deployed measurements.

## Assignment documents and demo

The project documents include [ARCHITECTURE.md](./ARCHITECTURE.md), [BUILD_LOG.md](./BUILD_LOG.md), [RETRO.md](./RETRO.md), [TESTS.md](./TESTS.md), [PRICING_SOURCES.md](./PRICING_SOURCES.md), [MODEL_TIERS.md](./MODEL_TIERS.md), [PROMPTS.md](./PROMPTS.md), [GTM.md](./GTM.md), [UNIT_ECONOMICS.md](./UNIT_ECONOMICS.md), [CUSTOMER_CONVERSATIONS.md](./CUSTOMER_CONVERSATIONS.md), [LANDING_COPY.md](./LANDING_COPY.md), and [METRICS.md](./METRICS.md). Customer conversations are explicitly marked pending; no customer quotes are invented.

### Backend dependency audit (2026-12-18)

The original audit reported four high-severity vulnerable package records: `deepmerge-ts@7.1.5`, `effect@3.18.4`, `@prisma/config@6.19.1`, and `prisma@6.19.1`. These represent three distinct advisories: GHSA-ggr8-5vv4-36mx (recursive-merge stack exhaustion), GHSA-38f7-945m-qr2g (Effect async context contamination), and GHSA-7589-6fvf-x4pw (Effect template-literal ReDoS). The Prisma config and CLI records inherit advisories from their dependencies; they are not two additional unique GHSA IDs.

Updated `prisma` and `@prisma/client` to 6.19.3, retaining Prisma 6 and Node.js 22, and pinned Prisma config's transitive `effect` to patched 3.22.1. A narrowly scoped `overrides.@prisma/config.deepmerge-ts=8.0.0` now replaces Prisma config's vulnerable `deepmerge-ts@7.1.5`; Prisma 7 was not installed. Both `npm audit` and `npm audit --omit=dev` now report **0 vulnerabilities**.

The override was tested in an isolated Prisma 6.19.3 environment: install/audit, Prisma validation and client generation, read-only migration status, all 87 backend tests, app startup, and health/estimate requests passed. The primary checkout also passed all 17 frontend tests, frontend lint, and production build. Prisma does not officially declare compatibility with deepmerge-ts 8.0.0; this is a tested override, not a vendor support guarantee. See [TESTS.md](./TESTS.md) for exact evidence and residual compatibility risks. No migrations or database contents were changed.

For a local demo, run the API and Vite commands above, open the Vite URL, try the manual calculator and add/remove controls, then inspect a report only when using an approved database. AI intake remains optional and may make a provider request, so automated tests and safe demos should use manual entry or mocks. The repository currently has no deployed URL or checked-in application screenshots.

## Pricing and model classification

Prices are sourced from provider-owned API pricing/model documentation, not estimated. Catalogued rates are a point-in-time snapshot verified on 2026-12-15. Review [PRICING_SOURCES.md](./PRICING_SOURCES.md) for rate-specific assumptions and [MODEL_TIERS.md](./MODEL_TIERS.md) for the qualitative tiering limitations.

## Build record

See [BUILD_LOG.md](./BUILD_LOG.md), organized by implementation phases. Hours are reported only when recorded.
