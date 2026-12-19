# Cost Engine Architecture

The cost engine is deterministic. It never uses an AI model or network response to calculate prices or savings.

## Baseline calculation

For one workload:

- Monthly input tokens = monthly requests × input tokens per request
- Monthly output tokens = monthly requests × output tokens per request
- Input cost = monthly input tokens / 1,000,000 × input price per million
- Output cost = monthly output tokens / 1,000,000 × output price per million
- Current monthly cost = input cost + output cost
- Estimated annual cost = monthly cost × 12

Full precision is kept internally. Display formatting rounds only at the presentation layer.

## Sequential optimization order

1. Calculate the baseline using the current model.
2. Select an eligible model downgrade.
3. Evaluate routing for suitable simple tasks.
4. Apply cache-read pricing to eligible repeated-prefix input.
5. Batch processing is skipped until verified catalogue fields exist.
6. Apply the assignment's assumed 20% committed-capacity discount to the resulting remaining spend.

The final optimized cost is reconstructed from these sequential groups. Individual savings are not subtracted by blindly adding percentages.

## Model downgrade

The engine filters catalogued models by:

- Public input and output pricing
- Quality requirement
- Conservative task suitability

`Must stay frontier` allows only frontier-tier alternatives. `Good enough is fine` allows balanced and appropriate economy models for simple work. `Cheapest that works` allows all tiers only where the task rule permits economy use.

The catalogue's quality tiers are editorial classifications, not benchmark results. Missing or incomplete task performance data produces a conservative limitation, not a claimed performance guarantee.

## Prompt caching

Caching uses only a model's separate `cachedInputPricePerMillion` value. A cache write price is not stored or assumed.

For planning purposes, the engine assumes 50% of repeated-prefix traffic receives a cache hit. This is a clearly labeled theoretical assumption, not a guaranteed cache-hit rate. It should not be read as provider-verified behavior.

If repeated prefix share is zero or cache-read pricing is null, caching is not applied or reported as savings.

## Batch processing

Batch processing remains unavailable. The catalogue does not contain verified batch eligibility or batch prices for every selected model/provider. Eligible traffic is therefore not given a discount.

## Intelligent routing

Routing applies only to Chat, Classification / Extraction, Summarization, and RAG / Q&A. Frontier-quality workloads are excluded. The engine uses a documented 30% traffic share for the cheaper model and keeps 70% on the selected model.

This is a planning assumption, not a benchmark or provider guarantee.

## Committed capacity

Committed capacity uses the assignment assumption of a 20% discount:

`committed capacity cost = eligible remaining spend × 0.80`

This is applied after the other sequential strategies. It is not treated as a verified universal provider discount, and actual availability depends on commercial agreements.

## Double counting and safety

The engine calculates the final cost from its resulting traffic groups instead of adding strategy savings percentages. Final cost is capped at baseline cost, savings are capped at current spending, and the savings percentage is capped at 100%.

Missing public pricing makes a workload unavailable rather than free or zero-cost.

## AI workload intake architecture

The browser sends plaintext descriptions to `POST /api/intake/parse`. React never receives or stores the server-side Groq key. The Express route validates the 20–4,000 character description, applies the existing per-IP minute limit, then reserves a maximum request amount in PostgreSQL before calling Groq's OpenAI-compatible Chat Completions endpoint (`https://api.groq.com/openai/v1/chat/completions`). The default model is `openai/gpt-oss-120b`; Groq lists this model as supporting strict JSON-schema Structured Outputs. The provider, base URL, key, and model are server environment configuration.

The request asks for strict JSON-schema output with all extraction fields required and additional properties disallowed. `workloadIntakeService.js` parses raw JSON without accepting markdown fences and validates it with strict Zod schemas, including provider/model compatibility and allowed task/quality enums. Each extracted field includes `explicit`, `inferred`, or `missing` metadata. Groq returns token usage as `usage.prompt_tokens` and `usage.completion_tokens`; those counts settle the reservation using Groq's published model rates.

The normalized result is sent back to the calculator. Users review and edit values, then explicitly confirm them before `POST /api/cost/calculate` is called. Cost values never come from the LLM.

## AI protection and fallback

- API key is server-only.
- Input is length-limited.
- Requests are limited to five per IP per minute.
- The PostgreSQL ledger reserves a maximum request cost atomically per UTC date, including each retry, before any provider request. It uses Groq's published rates: GPT-OSS 120B input/output $0.33/$0.71 per million tokens, and GPT-OSS 20B $0.17/$0.36. The service reserves output up to 8,192 tokens and estimates an input-token upper bound from the serialized request size, adding 25% plus 1,024 tokens of headroom; descriptions whose bound exceeds 64,000 tokens are rejected before calling Groq.
- Successful responses with valid usage counts replace the reservation with the calculated usage cost. Provider errors, network failures, timeouts, or missing usage retain the full reservation as unknown/held, favoring underuse over overspending. If measured usage exceeds the estimate, the actual amount is recorded and further requests are blocked when the daily total is exhausted.
- Ledger unavailability rejects AI requests before they reach Groq. Deploy the additive `groq_intake_budget` migration before enabling the provider; migration changes are not applied automatically.
- Temporary HTTP 429 responses are retried at most twice after the initial attempt, using `Retry-After` seconds or HTTP dates when supplied. Each retry reserves budget independently; if the delay would exceed the 15-second request deadline, the retry is not attempted.
- HTTP 429 rate-limit and quota/billing errors are distinguished and quota errors are never retried. HTTP 401, model-access errors, provider timeouts, and connection resets receive distinct safe error codes.
- Provider status, allowlisted error code/type, and request ID are exposed as sanitized diagnostics; provider error prose, prompts, and API keys are not returned or logged.
- Timeouts, rate limits, malformed JSON, invalid schema, missing configuration, and provider failures offer manual entry.
- Prompt text and API keys are not logged.

The $5 cap is an atomic, persistent application-side budget guard, not a provider-enforced spending limit. Its estimate uses published token rates and request/output bounds; rates and provider accounting can change, and an unexpectedly high measured request can exceed its reservation after the provider has processed it. Such usage is settled and blocks further requests once the ledger reaches the cap. Groq documents organization rate limits and usage fields, but this integration does not claim that a provider-side $5 spending control is configured or enforced.

## Persisted reports and public sharing

`POST /api/reports` validates workload input and calls the existing `calculateCombinedCost` service on the server. It persists the financial totals and a calculation snapshot through Prisma, then returns a random public ID. Client-submitted financial results are not trusted. The deterministic cost engine is unchanged.

Compatibility endpoints include `POST /api/workloads/validate` for validation-only responses and `POST /api/workloads/estimate` for a deterministic estimate without report persistence. The estimate route is registered independently from validation.

`GET /api/reports/:publicId` selects only the report fields needed for public display. `serializePublicReport` is an explicit allowlist: database IDs and all lead/contact data are excluded. `/report/:publicId` returns crawler-readable HTML with canonical, Open Graph, and Twitter metadata; the React report dashboard loads its data from the public endpoint. The generated Open Graph SVG uses savings totals only.

The report page provides a copyable public link and an optional lead form. Lead writes require explicit privacy acknowledgment, are rate-limited per IP, and are limited to one lead per report. Leads are stored separately and never added to public report serialization. The transactional email adapter is optional, server-only, and reports `sent`, `failed`, `not_configured`, `mocked`, or `test_skipped` without disclosing provider response bodies. Saving a lead does not depend on successful email delivery.

The schema migration adds fields to the existing `Report` and `Lead` tables. It does not reset or replace database contents. Apply pending migrations only against the intended database after reviewing them and confirming a backup.

## HTTP security and privacy

Express uses Helmet's standard security headers, with its default Content Security Policy enabled outside development; development disables CSP to avoid interfering with the local toolchain. CORS only reflects requests whose origin matches the configured allowlist. JSON request bodies are capped at 32 KB. Unknown routes return a fixed message rather than reflecting the request URL or query string. Express errors return safe messages without stack traces.

The workload and lead APIs validate input with Zod. Prisma query methods use parameterized database operations; no user-controlled SQL strings are constructed. The AI and email provider keys are server environment variables and are not referenced by the client. Provider diagnostics use allowlisted codes/statuses and do not include prompts, message bodies, keys, or contact details. Database availability, backups, TLS termination, secrets management, and edge-level abuse controls remain deployment responsibilities.
