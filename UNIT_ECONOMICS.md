# Unit economics

## Current status

Meterline has no implemented subscription, payment, or monetization flow. No revenue, conversion rate, customer acquisition cost, retention, or gross margin has been measured. This document describes the cost model to validate, not actual financial performance. No hosting provider or production pricing plan has been selected, so fixed infrastructure cost is currently unknown.

## Variable costs to measure

The optional AI intake is the only currently intended per-request model-provider cost. The backend has an operator-configured estimated cost of **$0.01 per request** and an estimated **$5 daily guard**. These are application guard assumptions, not invoices, usage guarantees, or provider-reported spend. The guard counts each provider attempt; retries can therefore reserve more than one estimate. Real cost should be reconciled against provider usage and billing before using it for financial reporting.

Cost-engine calculations use catalogue prices to estimate what a user's workload might cost at public list rates. This is not Meterline's own expense. The app does not execute those workload requests or charge users for them. Likewise, model savings displayed to a user are not Meterline revenue.

Transactional email is optional and currently uses a Resend-compatible API adapter. The provider's actual per-message plan, monthly included volume, and deliverability costs depend on the account and are not represented as a verified amount here. The email integration should remain disabled or in mock mode until sender-domain verification, deliverability, and pricing are confirmed.

Other costs include application hosting, managed PostgreSQL, backups, logs/monitoring, domain and TLS, support, and payment processing if subscriptions are introduced. These depend on traffic, data retention, region, provider, and service tier. Obtain current quotes and define a monthly budget before forecasting fixed cost.

## Revenue hypothesis and margin model

Potential pricing models to research—not implemented—include a free self-serve estimator, a paid team plan for saved workspaces and recurring reports, or a higher-priced enterprise offering for private deployment and governance. Pricing should be tested through customer conversations rather than assumed. Do not charge for or imply accuracy beyond the available public pricing snapshot and workload assumptions.

For a future plan, define:

- Monthly recurring revenue = paying accounts × realized monthly price per account.
- Variable cost per account = AI requests × actual provider cost per request + email volume × actual email unit cost + variable database/hosting allocation + payment fees.
- Gross profit = revenue − variable cost.
- Gross margin percentage = gross profit ÷ revenue × 100, when revenue is nonzero.
- Contribution after acquisition = gross profit − measured acquisition cost allocated to the account.

The free tier's AI limit should be tied to observed provider billing and abuse levels. Sensitivity analysis should vary paid conversion, AI-request volume, email usage, hosting tiers, and retention. Until those inputs are measured, report scenarios as ranges and label every input; do not state a projected margin as actual.

## Validation plan

First measure real beta usage with explicit consent and minimal event data. Reconcile estimated AI cost with provider statements, record support time, and test whether customers value saved/private reports enough to pay. Only then compare pricing tiers and estimate break-even accounts. Keep model catalogue prices, infrastructure bills, and subscription assumptions separate so customer savings are never mistaken for company revenue.
