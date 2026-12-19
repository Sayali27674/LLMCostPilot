# Test List

| Test file | Test name | What it verifies |
|---|---|---|
| `server/tests/costEngine.test.js` | calculates input cost | Monthly input token cost formula |
| `server/tests/costEngine.test.js` | calculates output cost | Monthly output token cost formula |
| `server/tests/costEngine.test.js` | calculates combined baseline cost | Input plus output cost |
| `server/tests/costEngine.test.js` | calculates multiple workloads combined | Combined workload totals |
| `server/tests/costEngine.test.js` | handles zero requests safely | Zero-traffic behavior |
| `server/tests/costEngine.test.js` | selects a cheaper eligible model | Model downgrade selection |
| `server/tests/costEngine.test.js` | restricts downgrade alternatives for frontier quality | Frontier quality restriction |
| `server/tests/costEngine.test.js` | reports no suitable alternative | Missing downgrade alternative behavior |
| `server/tests/costEngine.test.js` | handles null pricing | Explicit unavailable pricing |
| `server/tests/costEngine.test.js` | calculates caching | Cache-read calculation |
| `server/tests/costEngine.test.js` | marks caching unsupported | Missing cache support |
| `server/tests/costEngine.test.js` | marks caching unavailable | Missing cache price |
| `server/tests/costEngine.test.js` | batch traffic tests | Batch traffic and unavailable batch pricing |
| `server/tests/costEngine.test.js` | routing savings tests | 30% routing and quality safety |
| `server/tests/costEngine.test.js` | committed capacity test | 20% assignment discount |
| `server/tests/costEngine.test.js` | safety tests | Double-counting prevention and savings caps |
| `server/tests/costEngine.test.js` | unavailable strategy tests | No misleading savings |
| `server/tests/costEngine.test.js` | API endpoint tests | HTTP result and validation behavior |
| `server/tests/intake.test.js` | valid structured extraction | Valid AI JSON and normalized workloads |
| `server/tests/intake.test.js` | multiple workload extraction | Multiple extracted workloads |
| `server/tests/intake.test.js` | missing fields | Missing values remain null |
| `server/tests/intake.test.js` | invalid provider/model/schema tests | Invalid catalogue data is rejected |
| `server/tests/intake.test.js` | timeout/API failure/invalid JSON tests | AI fallback status handling |
| `server/tests/intake.test.js` | input/rate/daily cap tests | Abuse and cost protection |
| `server/tests/workloadIntakeService.test.js` | Groq endpoint/model request | Configured base URL/model, strict JSON schema, provider usage, and budget reservation callback |
| `server/tests/workloadIntakeService.test.js` | provider status classification | Temporary 429 retry, quota, invalid key, model access, invalid JSON, timeout, and connection reset |
| `server/tests/workloadIntakeService.test.js` | extraction schema | Provider/model pairing and strict task/quality enums |
| `server/tests/intakeBudgetService.test.js` | preflight reservation | Groq per-model rates, atomic daily reservation, and $5 budget exhaustion |
| `server/tests/intakeBudgetService.test.js` | usage settlement | Actual usage accounting, reservation release, and retained uncertain requests |
| `server/tests/intake.test.js` | budget and fallback tests | Fail-closed ledger error, budget exhaustion, per-retry reservations, safe manual fallback, and no live service calls |
| `server/tests/catalogueAndWorkloads.test.js` | Catalogue/workload tests | Catalogue, provider lookup, and workload validation |
| `server/tests/health.test.js` | Health test | API health response |
| `server/tests/reportsAndLeads.test.js` | Report persistence tests | Server-side recalculation, validation, unique public IDs, sanitized retrieval, 404, crawler metadata, and safe OG image |
| `server/tests/reportsAndLeads.test.js` | Lead API tests | Validation, privacy acknowledgment, one-per-report behavior, rate limit, and lead persistence despite email failure |
| `server/tests/emailService.test.js` | Email adapter tests | Test/mock modes do not send, Resend request shape, acceptance ID, sender validation, provider/network failure classification, and safe logs |
| `client/src/pages/CalculatorPage.test.jsx` | Calculator tests | Calculator interactions, report persistence, and report navigation |
| `client/src/pages/ReportPage.test.jsx` | report dashboard tests | Headline figures, workload comparison, unavailable pricing, share link, lead submission, and manual skip |
| `client/src/pages/ReportPage.test.jsx` | workload comparison tests | Breakdown and top model options |
| `client/src/pages/ReportPage.test.jsx` | unavailable pricing test | Missing-pricing presentation |

## Phase 6 verification record (2026-12-18)

Verified locally:

- Backend: `cd server; npm test` — **87 tests passed**.
- Frontend: `cd client; npm test` — **17 tests passed**.
- Frontend lint: `cd client; npm run lint` — passed.
- Production build: `cd client; npm run build` — passed; no Vite chunk-size warning after route/chart splitting.
- Prisma: `cd server; npx prisma validate` — passed. `npx prisma migrate status` reported all three migrations applied and schema up to date.
- Local API: `GET http://127.0.0.1:4000/api/health` returned HTTP 200. Two identical `/api/cost/calculate` requests returned equal current cost totals; invalid workload input returned HTTP 400. No database writes were made for this API check.
- Browser smoke check: local landing/calculator rendered; workload add/remove worked at a 375 px viewport with no horizontal overflow; invalid report ID displayed the report-not-found page. The expected API 404 for that invalid report is logged by the browser as a failed resource.
- Frontend dependency audit: `cd client; npm audit` — 0 vulnerabilities.
- Backend dependency audit (2026-12-18): initial `npm audit` and `npm audit --json` reported four high-severity package vulnerability records. The package records include inherited findings; there are three distinct GHSA advisories. Details and remediation are below.
- Post-remediation backend audit: `npm audit` — **0 vulnerabilities**; `npm audit --omit=dev` — **0 vulnerabilities**.
- Prisma client generation: npm installation generated a client reporting **6.19.3**. The regular in-place `npx prisma generate` attempt failed with Windows `EPERM` renaming `query_engine-windows.dll.node`; the running process was not stopped. To verify generation without touching the locked client or process, Prisma Client 6.19.3 was generated successfully to a temporary output directory using a copy of the schema.
- Local API after dependency update: `/api/health` returned HTTP 200; a catalogue-valid `POST /api/workloads/estimate` returned HTTP 200. No database writes were made.
- Report creation/retrieval, lead persistence despite mail failure, and email mock behavior are covered by the passing backend suite using mocked Prisma/provider boundaries; no real email was sent and no report/lead records were created for this audit.
- Isolated override compatibility test: installed Prisma/Client 6.19.3, Effect 3.22.1, and deepmerge-ts 8.0.0; npm install and audit passed with 0 vulnerabilities. Prisma validation, client generation, read-only migration status, 87 backend tests, application startup, health, and workload estimate all passed.
- GitHub Actions: `.github/workflows/ci.yml` was parsed locally and its steps mirror the local checks. It has not yet run on GitHub.
- Lighthouse and deployment: not run; there is no deployed URL, so no scores are claimed.

No live LLM requests or real emails were sent by automated tests. Email acceptance tests use mocked Resend responses. Report persistence tests use mocked Prisma; the migration status was inspected but Phase 6 tests did not create or delete database records.

## Groq intake integration verification (2026-12-19)

- Groq's official documentation was inspected for OpenAI-compatible Chat Completions, `openai/gpt-oss-120b` strict JSON-schema support, usage token fields, and published model rates. Automated HTTP responses are mocked; no Groq credentials or live credits are used.
- Backend `npm test`: **106 tests passed**. This includes mocked endpoint/model configuration, strict schema validation, Groq usage settlement, quota/rate-limit handling, timeout/network handling, atomic-budget behavior, exhaustion, and manual fallback.
- Frontend `npm test`: **17 tests passed**; `npm run lint` and `npm run build` passed.
- Backend and frontend `npm audit` and `npm audit --omit=dev` each reported **0 vulnerabilities**.
- `npx prisma validate` and `npx prisma generate` passed with Prisma Client **6.19.3**. Read-only `npx prisma migrate status` confirmed the original three migrations are applied and `20261219133000_groq_intake_budget` is pending; the command exits nonzero because a migration is pending. No migration was applied and no database writes were made.
- A loopback smoke test returned HTTP 200 for both `/api/health` and a valid `/api/workloads/estimate` request. Mock-based tests verified intake failure/manual fallback and budget exhaustion without making provider requests.
- A credential-pattern scan found no Groq key patterns in Git history or the built frontend bundle. This is a targeted scan, not proof that no secret of any form exists.
- Groq budget accounting adds a fourth additive Prisma migration. It has **not** been applied; AI intake fails closed until an operator reviews/applies the migration to the intended database.
- No live Groq request was made, and no credentials or real API credits were used.

## Backend advisory details and remediation (2026-12-18)

The initial locked dependency tree was `prisma@6.19.1 -> @prisma/config@6.19.1 -> deepmerge-ts@7.1.5, effect@3.18.4`. `prisma` is declared as a development dependency, while `@prisma/client` is a production dependency with an optional Prisma CLI peer. `npm audit --omit=dev` and `npm ls --omit=dev` still included the affected path, so the findings cannot be described as development-only. The Express request handlers do not call Prisma config merging; the remaining stack-exhaustion issue is in the transitive merge package. HTTP JSON cannot encode cyclic object graphs, but the dependency remains in the resolved production tree.

| Initial package record | Installed version | Severity | Advisory ID / root cause | Dependency path | Fixed version |
|---|---:|---|---|---|---|
| `deepmerge-ts` | 7.1.5 | High | [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) — recursive object graphs can exhaust the stack and crash the process | `server -> prisma@6.19.1 -> @prisma/config@6.19.1 -> deepmerge-ts@7.1.5` | 8.0.0 |
| `effect` | 3.18.4 | High | [GHSA-38f7-945m-qr2g](https://github.com/advisories/GHSA-38f7-945m-qr2g) — concurrent Effect fibers can lose or contaminate Node async-local context; [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) — ambiguous template-literal regexes can cause ReDoS on crafted input | `server -> prisma@6.19.1 -> @prisma/config@6.19.1 -> effect@3.18.4` | 3.20.0 fixes the first; 3.22.1 fixes both |
| `@prisma/config` | 6.19.1 | High | Inherited from the `deepmerge-ts` and `effect` advisories above; not a separate GHSA | `server -> prisma@6.19.1 -> @prisma/config@6.19.1` | Prisma 7.10.1 is npm's suggested tree-level fix; major upgrade, not applied |
| `prisma` | 6.19.1 | High | Inherited from `@prisma/config` and the advisories above; not a separate GHSA | Direct dev dependency; `@prisma/client@6.19.1` also declares it as an optional peer | Prisma 7.10.1 is npm's suggested tree-level fix; major upgrade, not applied |

`npm audit` counts four vulnerable package records (deepmerge-ts, effect, @prisma/config, prisma), while the two Effect advisories mean there are three distinct GHSA IDs. This distinction explains why the package table contains four records but names three unique advisories.

### Changes and remaining risk

- Updated `prisma` and `@prisma/client` from 6.19.1 to **6.19.3**, the available Prisma 6 patch, preserving the major version and Node.js 22 compatibility. [Prisma 6.19.3 release notes](https://github.com/prisma/orm/releases/tag/6.19.3) say it updates Effect to address a security vulnerability.
- Added a scoped npm override for `@prisma/config` to use **effect@3.22.1**. The [Effect 3.22.1 release](https://github.com/Effect-TS/effect/releases/tag/effect%403.22.1) fixes the template-literal matcher issue and is above the 3.20.0 floor for the async-context issue.
- Added `overrides["@prisma/config"]["deepmerge-ts"] = "8.0.0"`; no global override was added. Prisma config 6.19.3 declares `deepmerge-ts@7.1.5` exactly, so the scoped override is necessary to replace only that dependency in this project. The [8.0.0 release notes](https://github.com/RebeccaStevens/deepmerge-ts/releases/tag/v8.0.0) document breaking Map merge behavior and API changes.
- Compatibility evidence: installed `@prisma/config@6.19.3` dynamically imports the named `deepmerge` export and passes it to `c12` as the config merger. The override preserved that export and variadic merge behavior. A temporary config file forced the Prisma CLI down this config-loading path; validation, generation, and migration status all passed. A direct nested plain-object merge test also passed. All 87 backend tests and application startup/health/estimate checks passed in the isolated copy. The override is **not officially declared compatible by Prisma**; the exact dependency pin remains evidence that upstream validates 7.1.5, not 8.0.0.
- Current lock resolution is `prisma@6.19.3 -> @prisma/config@6.19.3 -> deepmerge-ts@8.0.0` and `effect@3.22.1`. Both audit modes report zero findings. Residual risk: future Prisma config behavior or unsupported custom configuration values may rely on v7-specific merge semantics; re-run these compatibility tests when Prisma or the override changes.
- Prisma 7 was not installed. Node 22.21 satisfies its runtime requirement, but the project's `prisma-client-js` generator, datasource URL in schema, and no-adapter `PrismaClient` construction would require the documented generator/import, Prisma config, and PostgreSQL adapter changes. See the [Prisma 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7); no major upgrade was made.

Prisma validation passed and `npx prisma migrate status` reported all three existing migrations applied and the schema up to date. No migration was run, and the database was not reset or modified. The client generated successfully to an isolated output directory; the in-place generation attempt was blocked by the Windows query-engine DLL lock.

## Commands

Run the server tests:

```powershell
cd server
npm test
```

Run the client tests:

```powershell
cd client
$env:NODE_OPTIONS="--max-old-space-size=4096"
npm run lint
npm test
npm run build
npm audit
```

Run backend dependency audit and Prisma checks:

```powershell
cd server
npm audit
npx prisma validate
npx prisma migrate status
```
