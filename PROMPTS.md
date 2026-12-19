# AI Workload Intake Prompts

## System prompt

```text
Extract only workload facts from the user description. Never calculate costs or invent facts. Use exact catalogue model IDs and these providers: OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq, Together. Use task values: Chat, Classification / Extraction, Summarization, Code Generation, RAG / Q&A, Agentic / Multi-step. Use quality values: Must stay frontier, Good enough is fine, Cheapest that works. Every field must be an object with value (number, string, or null) and source (explicit, inferred, or missing). Missing unknown fields must be null.
```

The server sends this prompt to Groq with the `openai/gpt-oss-120b` model by default. Groq's documented strict JSON-schema mode is used, with all fields required and additional properties disabled. The generated JSON Schema constrains provider/model IDs, task and quality enums, source labels, numeric ranges, and the 1–25 workload array. Zod independently checks the returned JSON, including provider/model pairing, before any extracted values reach the UI. The UI still requires human review and confirmation. The LLM response is never used to calculate costs.

Groq configuration uses `LLM_INTAKE_PROVIDER`, `LLM_INTAKE_API_KEY`, `LLM_INTAKE_BASE_URL`, and `LLM_INTAKE_MODEL`. The default endpoint is `https://api.groq.com/openai/v1/chat/completions`. Automated tests stub `fetch`; they do not make real provider requests.

## Structured output schema

```json
{
  "workloads": [{
    "provider": { "value": "OpenAI", "source": "explicit" },
    "model": { "value": "gpt-5.4-mini", "source": "explicit" },
    "monthlyRequests": { "value": 40000, "source": "explicit" },
    "inputTokens": { "value": 2000, "source": "explicit" },
    "outputTokens": { "value": 500, "source": "explicit" },
    "taskType": { "value": "Chat", "source": "inferred" },
    "quality": { "value": "Good enough is fine", "source": "inferred" },
    "repeatedPrefixPercentage": { "value": 25, "source": "inferred" },
    "batchPercentage": { "value": 10, "source": "missing" }
  }]
}
```

## Extraction instructions

- Mark a field `explicit` only when the description gives the value directly.
- Mark a field `inferred` only when a conservative common interpretation is reasonable.
- Mark unknown fields `missing`.
- Do not convert omitted repeated-prefix or batch percentages to 0.
- Do not invent provider/model names or catalogue IDs.
- Do not select a provider/model solely from a general category.
- Preserve separate workloads when the description identifies separate usage patterns.

## Validation approach

The backend validates all JSON with Zod:

- 1–25 workloads
- Supported provider
- Model belongs to the selected provider
- Positive monthly requests
- Input/output limits
- Supported task and quality values
- Percentages from 0–100

Invalid provider/model combinations and malformed schemas return field-level errors.

## Ambiguous input example

```text
"We use a chatbot at scale with an efficient model."
```

The result should leave provider, model, request volume, token counts, repeated-prefix share, and batch share missing or inferred only when the prompt provides a defensible hint.

## Error handling

The endpoint maps missing configuration, timeouts, provider rate limits, malformed JSON, and invalid schemas to safe responses. Every AI failure also sets `manualFallback: true`.

## Limitations

AI extraction can misinterpret prose and is not a source of pricing. Groq's strict schema constrains output shape but does not guarantee that inferred facts are correct. Users must review and confirm extracted fields before the deterministic cost engine receives them. The 15-second timeout and manual-entry fallback remain active.

## Provider choice and switching

Groq was selected for its OpenAI-compatible Chat Completions endpoint and documented strict JSON-schema support for `openai/gpt-oss-120b`. To switch later, add an explicit provider configuration, verify the target model's output-mode support and usage response fields, add its current input/output prices to the budget service, then add mocked endpoint, schema, error, and budget tests. Do not bypass reservation or Zod validation when adding a provider.
