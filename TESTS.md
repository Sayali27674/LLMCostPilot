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
| `server/tests/costEngine.test.js` | safety tests | Double counting and savings limits |
| `server/tests/costEngine.test.js` | unavailable strategy tests | No misleading savings |
| `server/tests/costEngine.test.js` | API endpoint tests | HTTP result and validation behavior |
| `server/tests/intake.test.js` | valid structured extraction | Valid AI JSON and normalized workloads |
| `server/tests/intake.test.js` | multiple workload extraction | Multiple extracted workloads |
| `server/tests/intake.test.js` | missing fields | Missing values remain null |
| `server/tests/intake.test.js` | invalid provider/model/schema tests | Invalid catalogue data is rejected |
| `server/tests/intake.test.js` | timeout/API failure/invalid JSON tests | AI fallback status handling |
| `server/tests/intake.test.js` | input/rate/daily cap tests | Abuse and cost protection |
| `server/tests/workloadIntakeService.test.js` | provider status classification | Temporary 429 retry, quota, invalid key, model access, timeout, and connection reset |
| `server/tests/catalogueAndWorkloads.test.js` | Catalogue/workload tests | Catalogue, provider lookup, and workload validation |
| `server/tests/health.test.js` | Health test | API health response |
| `server/tests/reportsAndLeads.test.js` | Report persistence tests | Server-side recalculation, validation, unique public IDs, sanitized retrieval, 404, crawler metadata, and safe OG image |
| `server/tests/reportsAndLeads.test.js` | Lead API tests | Validation, privacy acknowledgment, one-per-report behavior, rate limit, and lead persistence despite email failure |
| `server/tests/emailService.test.js` | Email adapter tests | Test mode does not send, missing configuration, and provider failure without leaking response data |
| `client/src/pages/CalculatorPage.test.jsx` | Calculator tests | Calculator interactions, report persistence, and report navigation |
| `client/src/pages/ReportPage.test.jsx` | report dashboard tests | Headline figures, workload comparison, unavailable pricing, share link, lead submission, and manual skip |
| `client/src/pages/ReportPage.test.jsx` | workload comparison tests | Breakdown and top model options |
| `client/src/pages/ReportPage.test.jsx` | unavailable pricing test | Missing-pricing presentation |

Run the server tests:

```powershell
cd server
npm test
```

Run the client tests:

```powershell
cd client
$env:NODE_OPTIONS="--max-old-space-size=4096"
npm test
```
