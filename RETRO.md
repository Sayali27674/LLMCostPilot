# Phase 6 Retrospective

Drafted from repository history and verified Phase 6 work. Personal reactions should be reviewed and edited by the project owner before submission.

## 1. What was the most challenging part of building the LLM Cost Optimizer, and how did you overcome it?

The hardest part was keeping the product honest while connecting several different kinds of behavior. The intake model can extract workload fields, but it must not calculate prices; the cost engine must remain deterministic; a report is recalculated by the server; and the public report must not expose the private lead record. Email delivery adds another failure boundary: a lead can be saved even if the provider is unavailable, and a provider acceptance must not be described as guaranteed inbox delivery.

I addressed this by keeping those responsibilities in separate services and routes. The report service calls the existing deterministic engine and serializes public output through an explicit allowlist. The lead route persists the lead before calling the optional email adapter. Tests use mocked provider responses and check privacy boundaries, failure behavior, and whether acceptance is confirmed. During Phase 6, regression tests also exposed that `/api/workloads/estimate` was registered inside the validation handler. I moved it to top-level route registration and added a test that calls it before any validation request.

Database and deployment setup was another practical challenge. The migration status is now up to date locally, but a working local database does not prove a production deployment. I kept migration operations separate from the application work and did not reset or recreate the database. The remaining work is to test against an explicitly approved production environment rather than infer success from local tests.

## 2. Which technical decision or implementation are you most proud of, and why?

I am most proud of the boundary between AI-assisted extraction and deterministic cost calculation. The AI intake produces structured workload facts and source labels for user review; the user must confirm the values; then the server validates them and performs pricing calculations using the existing catalogue and cost engine. This prevents a generated response from directly setting financial results. Missing catalogued pricing is represented as unavailable instead of being silently treated as zero.

I am also proud of the public report allowlist and the separation between a report and a lead. Reports are recalculated server-side and receive random public IDs. Public retrieval selects only report fields needed for presentation, while email, company, and role remain stored in the separate lead record. Tests exercise attempts to expose internal IDs and lead data. This makes the privacy decision concrete in code, rather than relying on frontend conventions.

Phase 6 improved the delivery around these decisions: report charts and page routes are split into lazy chunks, the chart chunk stays below Vite's 500 kB warning threshold, and the server applies Helmet headers. CI now describes the same test, schema validation, generation, lint, and build checks used locally. These are engineering improvements, not proof of deployment or measured real-world performance. The deployment and Lighthouse work remains pending, so I would not claim the full release is production-ready yet.

## 3. What did you learn while developing this project, both technically and professionally?

Technically, I learned to treat planning assumptions, public price data, and actual provider bills as different things. A cache-hit share, routing percentage, or committed-capacity discount can be useful for a scenario, but none should be presented as a verified result unless the source supports it. I also learned that deterministic calculations are easier to test and explain when the optimization steps are composed in a defined order instead of adding independent percentage discounts that may overlap.

The report and email work reinforced the value of designing for partial failure. Database persistence, public serialization, and email delivery are separate operations with different privacy and reliability requirements. A safe response can state that the lead was saved while the provider did not accept the email. Provider response text and secrets should not be copied into logs or browser messages; an HTTP status and allowlisted error category are more useful and safer.

Professionally, I learned to distinguish evidence from intention. A passing mocked email test does not mean an email was sent; a successful migration-status check does not mean an application was deployed; and a responsive layout inspection is not a Lighthouse accessibility score. The project documentation now records those boundaries. I also found that automated tests can reveal structural bugs that a happy-path manual flow may miss, such as a route registered only after another route has been invoked.

## 4. If you had more time to improve the application, what would you change or add, and why?

First, I would resolve the backend dependency audit findings carefully. The audit reports four high-severity advisories through the Prisma CLI/config dependency tree, and npm's suggested fix is a major Prisma upgrade. I would test an upgrade on a separate branch, review the Prisma migration and client-generation changes, and run all database and application tests before selecting it. I would not apply a forced major upgrade or run a destructive migration against the existing database.

Second, I would deploy to an explicitly authorized staging environment with a separate database, configure secrets through the host's secret manager, and verify migration status, report creation and retrieval, lead capture in mock mode, refresh links, CORS, and email against a controlled authorized mailbox. The current local migration status is up to date, but there is no verified public application URL. I would add a repeatable end-to-end test that uses a disposable test database rather than a developer's saved data.

Third, I would conduct the three customer conversations that are currently pending, then use the observed misunderstandings to improve workload labels and report explanations. I would also add privacy-reviewed analytics only if users consent and a retention policy is defined. Finally, I would run Lighthouse on the deployed site, document real scores, and iterate on any measured accessibility or performance issues. No Lighthouse scores or interview findings are claimed yet.

## 5. What would you do differently if you started this project again from scratch?

I would begin by writing down the trust boundaries and data flow before building screens: which inputs are user-controlled, which fields come from the model catalogue, where calculations happen, what is persisted, what is public, and what must remain private. That would make it easier to plan API shapes, database snapshots, public serializers, and failure handling together. I would also decide earlier how crawler-friendly report HTML relates to the interactive React report, so both URLs and refresh behavior are clear from the start.

I would introduce a disposable database-backed integration-test setup and a minimal CI workflow earlier. Unit tests caught cost and validation behavior, but the route-registration regression showed why endpoints should also be tested independently and in a fresh process. A clean Node 22 CI environment would avoid coupling test evidence to a developer's database, environment variables, or locked Windows Prisma engine.

I would establish a deployment target only after checking account access, database ownership, environment-variable needs, and expected costs. I would then maintain a written release checklist for migration review, backups, CORS, secret handling, email sender verification, and rollback. Finally, I would schedule customer discovery and accessibility checks before treating the feature set as complete. These steps would not eliminate iteration, but they would make assumptions and operational blockers visible sooner without sacrificing the deterministic engine or existing data.
