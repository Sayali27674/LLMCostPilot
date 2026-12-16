import { z } from "zod";
import { MODEL_CATALOGUE, PROVIDERS } from "../src/data/modelCatalogue.js";

const workloadSchema = z.object({
  id: z.string().min(1).optional(),
  workloadId: z.string().min(1).optional(),
  provider: z.enum(PROVIDERS, {
    error: "Choose a provider from the supported provider list.",
  }),
  model: z.string({
    error: "Choose a model from the selected provider.",
  }).min(1, "Choose a model from the selected provider."),
  monthlyRequests: z.number({
    error: "Monthly requests must be a number.",
  }).int("Monthly requests must be a whole number.")
    .min(1, "Enter at least one request per month.")
    .max(100_000_000, "Monthly requests cannot exceed 100 million."),
  inputTokens: z.number({
    error: "Average input tokens must be a number.",
  }).int("Average input tokens must be a whole number.")
    .min(1, "Average input tokens must be at least 1.")
    .max(1_000_000, "Average input tokens cannot exceed 1 million."),
  outputTokens: z.number({
    error: "Average output tokens must be a number.",
  }).int("Average output tokens must be a whole number.")
    .min(1, "Average output tokens must be at least 1.")
    .max(1_000_000, "Average output tokens cannot exceed 1 million."),
  taskType: z.enum([
    "Chat",
    "Classification / Extraction",
    "Summarization",
    "Code Generation",
    "RAG / Q&A",
    "Agentic / Multi-step",
  ], {
    error: "Choose a supported task type.",
  }),
  quality: z.enum([
    "Must stay frontier",
    "Good enough is fine",
    "Cheapest that works",
  ], {
    error: "Choose a supported quality requirement.",
  }),
  repeatedPrefixPercentage: z.number({
    error: "Repeated input prefix share must be a number.",
  }).min(0, "Repeated input prefix share cannot be negative.")
    .max(100, "Repeated input prefix share cannot exceed 100%."),
  batchPercentage: z.number({
    error: "Batch-eligible traffic must be a number.",
  }).min(0, "Batch-eligible traffic cannot be negative.")
    .max(100, "Batch-eligible traffic cannot exceed 100%."),
}).superRefine((workload, context) => {
  const modelExists = MODEL_CATALOGUE.some(
    (model) => model.provider === workload.provider && model.modelId === workload.model,
  );

  if (!modelExists) {
    context.addIssue({
      code: "custom",
      path: ["model"],
      message: "That model is not available for the selected provider.",
    });
  }
});

export const workloadsRequestSchema = z.object({
  workloads: z.array(workloadSchema)
    .min(1, "Add at least one workload.")
    .max(25, "You can validate up to 25 workloads at a time."),
});
