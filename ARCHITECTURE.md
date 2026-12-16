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
