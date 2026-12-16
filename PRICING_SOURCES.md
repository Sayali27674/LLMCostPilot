# Model pricing sources

Pricing was checked on **2026-12-15** against official provider-owned API documentation. The catalogue records token prices in USD per 1 million tokens. Its `lastVerified` value is the date the source was checked, not a promise that a provider will keep the price unchanged.

## Official sources and catalogue coverage

| Provider | Official pricing source | Official model/API ID source | Catalogue models |
|---|---|---|---|
| OpenAI | [API pricing](https://developers.openai.com/api/docs/pricing) | Same pricing page | `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano` |
| Anthropic | [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) | [Models overview](https://platform.claude.com/docs/en/models/overview) | `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` |
| Google Gemini | [Gemini API pricing](https://aistudio.google.com/docs/pricing) | [Gemini API models](https://aistudio.google.com/docs/models) | `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen` |
| Mistral | [Inference pricing](https://docs.mistral.ai/inference/pricing/) | Official model pages: [Large 4](https://docs.mistral.ai/models/mistral-large-4-0/), [Small 4](https://docs.mistral.ai/models/mistral-small-4-0-26-03/), [Ministral 3 3B](https://docs.mistral.ai/models/ministral-3-3b-25-12/) | `mistral-large-4-0`, `mistral-small-4-0`, `ministral-3-3b-25-12` |
| DeepSeek | [Models and pricing](https://api-docs.deepseek.com/quick_start/pricing) | Same pricing page | `deepseek-v4-pro`, `deepseek-flash` |
| Groq | [Supported models and prices](https://console.groq.com/docs/models) | Same models page | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` |
| Together | [Serverless models](https://docs.together.ai/docs/serverless/models) | Same models page | `moonshotai/Kimi-K3.1-Pro`, `MiniMaxAI/MiniMax-M3.1-Flash`, `Qwen/Qwen3.5-9B` |

Each catalogue row in `server/src/data/modelCatalogue.js` retains its source URL and verification date.

## Price assumptions and limitations

- **OpenAI:** The catalogue uses Standard token prices. Cached-input prices are stored separately. Fast, Batch, Flex, regional processing, and other modes can have different prices.
- **Anthropic:** Base input/output token rates are recorded, with cache-read rates in the separate cached-input field. Haiku 5.5's listed price is a starting rate for prompts up to 100,000 tokens; a higher rate applies above that prompt size. Batch and long-context pricing differ.
- **Google Gemini:** Paid-tier Standard rates are recorded. The free tier, Batch, Flex, Priority, grounding/tool calls, caching, and token-counting of thinking content can change the bill.
- **Mistral:** Global inference prices are used. Mistral's pricing page notes a 10% regional inference premium for supported models. Cached-input is `null` where the official table has no cached price.
- **DeepSeek:** The catalogue uses the official peak-hour cache-miss input price and peak-hour output price. Official rates vary with peak/off-peak periods; cache-hit input is recorded separately. Off-peak rates are half the listed peak rates.
- **Groq:** GPT OSS 120B and GPT OSS 20B use the per-token rates displayed on Groq's page. The page lists `Contact Sales` for the two selected Llama production models, so their input, output, and cached-input prices are `null` and explicitly unavailable.
- **Together:** Standard serverless token rates are used. Together US-only inference has a 25% premium. Cached-input prices are separate; absent rates are represented as `null`.
- `null` means **unavailable from the cited public token-rate source**. It is not zero and must not be used as zero in cost calculations.
- Advertised token rates do not include discounts negotiated for an individual account, taxes, provisioned capacity, image/audio/tool costs, minimums, or usage patterns beyond the stated pricing basis.
- This is a small representative catalogue, not a complete list of every model or endpoint. Check the linked live provider pages before making purchasing decisions.

## Cost-engine limitations

- Cached input: only separate `cachedInputPricePerMillion` values in the catalogue are used. Cache write prices are not catalogued and are not assumed.
- Prompt caching: the engine uses a configurable 50% planning hit assumption for repeated-prefix traffic. This is a theoretical planning assumption, not a verified provider cache-hit guarantee.
- Batch: no verified cross-provider batch price or discount exists in the catalogue. Batch savings remain unavailable.
- Committed capacity: the engine applies the assignment's assumed 20% discount only as a labelled planning scenario, not as a provider-verified universal rate.
