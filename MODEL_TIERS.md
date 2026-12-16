# Model and quality tiers

The catalogue separates two different ideas:

- **Model tier** describes the model's position within its provider family: `flagship`, `mid-tier`, or `low-cost`.
- **Quality tier** is a broad, editorial grouping: `frontier`, `balanced`, or `economy`.

These are informational labels, not benchmark results, provider guarantees, or recommendations. The catalogue does not yet automatically recommend a model for a workload.

## How labels are assigned

- A model is usually marked **flagship / frontier** when the provider describes it as a leading or strongest model for demanding reasoning or complex tasks. Examples include OpenAI's GPT-5.4, Anthropic's Opus 5.5, Gemini 4 Carbon, and Mistral Large 4.
- A model is usually marked **mid-tier / balanced** when it is positioned for a broad balance of capability, throughput, and cost. Examples include mini/sonnet/Neon/Small variants.
- A model is usually marked **low-cost / economy** when its naming, model-size positioning, or provider description emphasizes smaller, faster, high-volume, or cost-efficient use. Examples include nano/Haiku/Hydrogen/Ministral variants.
- Groq's GPT OSS 120B is listed as the provider's featured open-weight model; its GPT OSS 20B and Llama 70B/8B labels use published model-family descriptions and parameter sizes as rough relative distinctions. They do not predict performance on an individual workload.
- Together-hosted models use the same broad editorial categories based on provider descriptions and published model size/positioning.

## Sources

Provider model descriptions used for the qualitative grouping:

- [OpenAI API pricing and model families](https://developers.openai.com/api/docs/pricing)
- [Anthropic models overview](https://platform.claude.com/docs/en/models/overview)
- [Google Gemini models](https://aistudio.google.com/docs/models)
- [Mistral model catalogue](https://docs.mistral.ai/models/)
- [DeepSeek models and pricing](https://api-docs.deepseek.com/quick_start/pricing)
- [Groq supported models](https://console.groq.com/docs/models)
- [Together serverless models](https://docs.together.ai/docs/serverless/models)

The names and family roles reflect provider descriptions available when the catalogue was reviewed. Provider source links and verification dates are attached to individual model entries.

## Limitations

- No common, task-specific benchmark was applied across providers.
- Quality, latency, context behavior, safety, and cost depend on prompts, settings, endpoint, data, and account terms.
- Model tiers are not interchangeable with the calculator's user-entered quality requirement (`Must stay frontier`, `Good enough is fine`, or `Cheapest that works`).
- Validate candidate models with representative workload evaluations before routing production traffic.

## Task suitability rules for recommendations

The following conservative rules are used by the cost engine:

- `Must stay frontier`: only models labelled `frontier`.
- `Good enough is fine`: frontier and balanced models are allowed; economy models are allowed for Classification / Extraction, Summarization, and RAG / Q&A tasks.
- `Cheapest that works`: economy and higher tiers can be considered, with economy excluded for Code Generation and Agentic / Multi-step workloads.

Routing is additionally limited to Chat, Classification / Extraction, Summarization, and RAG / Q&A. Frontier-quality workloads are never routed to cheaper tiers.
