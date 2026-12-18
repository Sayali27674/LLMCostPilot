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
├── MODEL_TIERS.md
└── PRICING_SOURCES.md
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
LLM_INTAKE_API_KEY=
LLM_INTAKE_API_URL=https://api.openai.com/v1/chat/completions
LLM_INTAKE_MODEL=gpt-4.1-mini
LLM_INTAKE_TIMEOUT_MS=15000
LLM_INTAKE_ESTIMATED_COST_PER_REQUEST_USD=0.01
```

The API key must never use a `VITE_` prefix. Without the key or when the provider fails, the calculator remains available with manual entry. The daily cap uses operator-configured estimated call cost and is not a provider-guaranteed usage total.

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
npm test
npm run build

cd ..\server
npm test
```

## PostgreSQL and Prisma

The additive `persistent_reports_and_leads` migration extends the existing `Report` and `Lead` models. It adds fields only; it does not reset or replace database contents. The migration has not been applied in the current environment because the configured PostgreSQL host was unreachable.

After adding a valid PostgreSQL URL to `server/.env`, run:

```powershell
cd server
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

Review the pending migration and confirm a backup/target database before applying it. `Workload` references its provider/model catalogue entry and report; `Lead` references its report. Persisted reports use a JSON snapshot of the deterministic calculation and do not modify the pricing catalogue.

## Pricing and model classification

Prices are sourced from provider-owned API pricing/model documentation, not estimated. Catalogued rates are a point-in-time snapshot verified on 2026-12-15. Review [PRICING_SOURCES.md](./PRICING_SOURCES.md) for rate-specific assumptions and [MODEL_TIERS.md](./MODEL_TIERS.md) for the qualitative tiering limitations.

## Build record

See [BUILD_LOG.md](./BUILD_LOG.md), organized by implementation phases. Hours are reported only when recorded.
