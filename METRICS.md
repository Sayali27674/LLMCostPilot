# Product metrics

## Measurement status and privacy

The application currently has no analytics or product-event instrumentation. The metrics below are definitions and an implementation plan, not measured results. Do not add analytics until the privacy notice, consent model, retention period, and event minimization are reviewed. Never send prompts, API keys, email addresses, company names, workload contents, or public report IDs to an analytics system.

## Funnel and product metrics

- **Activation:** a session that reaches a successful report view after entering a valid workload. Measure as aggregate counts of calculator starts and report views, not by recording workload values. Compare activated sessions with calculator starts.
- **Conversion:** the share of activated sessions that voluntarily submit the optional report-email form, and eventually the share of qualified users who choose a paid plan if one is introduced. There is no paid plan today; email submission is not equivalent to a sale.
- **Retention:** returning users who revisit a saved report or create another report within a defined interval, such as 7 or 30 days. The report ID should not be retained in an analytics event; use privacy-reviewed aggregate or short-lived pseudonymous measurement.
- **Engagement:** completion of workload entry, use of manual versus AI intake, edits before confirmation, interaction with assumptions/model comparisons, and report-link copying. Collect only event names and coarse counts; avoid storing descriptions or token values.
- **Reliability:** API success/error rates, latency percentiles, database availability, provider timeout/rate-limit categories, and email accepted/failure categories. Log status classes and allowlisted error codes without secrets or personal data.

## Business and quality measures

Track catalogue-source review freshness, share of workloads with unavailable pricing, estimate completion, support requests, and user-reported confidence. If customer interviews occur, summarize themes without converting a small qualitative sample into a statistical claim. Cost-engine quality should be checked with deterministic unit and regression tests; estimate size is not a quality metric by itself.

## Instrumentation and review plan

Before instrumenting, document event schemas and retention, obtain consent where required, and test that sensitive payload fields cannot enter events. Report aggregate counts with denominators and time windows. Establish a baseline during a consented beta before setting targets. No activation, conversion, retention, engagement, reliability, Lighthouse, or revenue results are claimed in this document.
