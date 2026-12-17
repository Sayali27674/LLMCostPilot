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
- Complete report dashboard with workload breakdown, model comparison, charts, copy, and print actions.
- API health check and provider-specific model lookup.
- Initial PostgreSQL/Prisma schema for reports, workloads, models, model pricing history, and leads.
- Official-source pricing notes in [PRICING_SOURCES.md](./PRICING_SOURCES.md).

The calculator calculates results locally through the backend cost API and stores the latest workload/report data in browser storage. Database report persistence is not implemented in this phase; do not enter sensitive information.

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

No usable database URL is configured in the current environment; no database connection or migration is claimed.

After adding a valid PostgreSQL URL to `server/.env`, run:

```powershell
cd server
npx prisma validate
npx prisma generate
npx prisma migrate dev --name day2_model_catalogue
```

The schema has `Report`, `Workload`, `Model`, `ModelPricing`, and `Lead` models. `Workload` references its provider/model catalogue entry and report; `Lead` references its report. The API currently does not write to these tables.

## Pricing and model classification

Prices are sourced from provider-owned API pricing/model documentation, not estimated. Catalogued rates are a point-in-time snapshot verified on 2026-12-15. Review [PRICING_SOURCES.md](./PRICING_SOURCES.md) for rate-specific assumptions and [MODEL_TIERS.md](./MODEL_TIERS.md) for the qualitative tiering limitations.

## Build record

See [BUILD_LOG.md](./BUILD_LOG.md). Hours are reported only when recorded.

## Later work

- Persistent reports and public report links.
- Lead capture, email delivery, and public report pages.
