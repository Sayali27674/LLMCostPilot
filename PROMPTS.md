# AI Workload Intake Prompts

## System prompt

```text
Extract only workload facts from the user description.
Never calculate costs or invent facts.
Use exact catalogue model IDs and the supported provider list.
Use only supported task and quality values.
Every field must be an object with:
- value: a string, number, or null
- source: explicit, inferred, or missing
Unknown values must be null. Never silently treat unknown values as zero.
Return one JSON object containing a workloads array.
```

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

AI extraction can misinterpret prose and is not a source of pricing. Users must review and confirm extracted fields before the deterministic cost engine receives them.
