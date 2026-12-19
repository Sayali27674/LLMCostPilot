# Go-to-market plan

## Status and positioning

Meterline is a planning tool for engineering teams that want to compare LLM workload costs across a small, sourced model catalogue before changing production routing. It combines user-provided request and token estimates with public list-price snapshots. Its differentiation is explainability: users can inspect each workload, assumptions, unsupported pricing, and optimization strategy instead of receiving an opaque savings promise. Meterline is not yet a production observability, billing reconciliation, or automatic model-routing product.

## Initial customer hypothesis

The initial audience hypothesis is small and mid-sized software teams already using one or more hosted LLM APIs, especially technical founders, platform engineers, and engineering managers who cannot easily map token spend to individual workload types. Likely early users have a few known workloads and can estimate monthly requests and average input/output tokens. The product is less suitable for teams that need invoice-accurate attribution, custom enterprise contracts, private deployment, compliance certification, or automated enforcement; those capabilities are not implemented.

These are hypotheses, not validated segments. No customer interviews, conversion data, or willingness-to-pay research have been recorded. The next discovery step is to speak with engineers and budget owners about how they currently find model spend, what makes an estimate trustworthy, and what decision they would take after seeing a report. Conversations should be documented accurately in [CUSTOMER_CONVERSATIONS.md](./CUSTOMER_CONVERSATIONS.md), including negative feedback.

## Value proposition and positioning

**For engineering teams evaluating LLM spending, Meterline turns a short workload inventory into an explainable comparison of current and lower-cost model options.** Users review any AI-extracted fields before calculation; all estimates are recalculated by the deterministic cost engine. Public pricing is distinguished from planning assumptions such as routing share, cache hits, and committed capacity. Missing prices remain unavailable rather than being treated as zero.

The primary call to action is to analyze costs. The product should lead with transparent assumptions and educational value, not guaranteed savings. The current landing-page spending illustration is explicitly labeled illustrative.

## Acquisition and launch experiments

The lowest-cost initial channels to test are technical writing about token-cost estimation, founder and engineering communities, developer forums where self-promotion is permitted, and direct conversations with teams already evaluating several model providers. Each channel is an experiment; no reach, acquisition cost, or conversion rate is assumed. Educational content can demonstrate how request volume, input/output token mix, and pricing snapshots affect a forecast.

A responsible beta sequence is: recruit a small group of consenting technical users; observe whether they can enter or review a workload without assistance; ask them to challenge an estimate and its assumptions; fix confusing fields; then invite broader use. Do not upload customer prompts or credentials. Public report links contain cost and workload details and should be treated as shareable information.

## Funnel and launch criteria

Measure visits, calculator starts, valid report creation, report revisits, and voluntary lead-form completion only after privacy-respecting analytics are deliberately implemented. The current app does not have analytics instrumentation, so there are no measured funnel baselines. Before a public launch, verify production hosting, database backups, rate limits, privacy notice and retention policy, email sender authorization, accessibility, and provider pricing freshness. A launch decision should depend on observed user comprehension and operational readiness, not a fabricated growth target.
