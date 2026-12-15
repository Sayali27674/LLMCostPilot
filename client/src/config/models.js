export const PROVIDERS = [
  "OpenAI",
  "Anthropic",
  "Google Gemini",
  "Mistral",
  "DeepSeek",
  "Groq",
  "Together",
];

export const MODELS_BY_PROVIDER = {
  OpenAI: ["GPT-5", "GPT-5 mini", "GPT-4.1", "GPT-4.1 mini", "o3", "o4-mini"],
  Anthropic: ["Claude Opus 4.1", "Claude Sonnet 4", "Claude Haiku 3.5"],
  "Google Gemini": ["Gemini 2.5 Pro", "Gemini 2.5 Flash", "Gemini 2.0 Flash"],
  Mistral: ["Mistral Large", "Mistral Medium", "Mistral Small", "Codestral"],
  DeepSeek: ["DeepSeek-V3", "DeepSeek-R1"],
  Groq: ["Llama 4 Maverick", "Llama 3.3 70B", "Qwen 3"],
  Together: ["Llama 4 Maverick", "Qwen 3", "DeepSeek-V3"],
};
