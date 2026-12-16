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
| `server/tests/catalogueAndWorkloads.test.js` | Catalogue/workload tests | Catalogue, provider lookup, and workload validation |
| `server/tests/health.test.js` | Health test | API health response |
| `client/src/pages/CalculatorPage.test.jsx` | Calculator tests | Calculator interactions and cost API submission |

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
