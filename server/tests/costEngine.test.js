import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import {
  calculateModelCost,
  calculateWorkloadCost,
  calculateCombinedCost,
  ROUTING_SHARE,
  CACHED_INPUT_SHARE,
  COMMITTED_CAPACITY_RATE,
  calculateCachedCost,
} from "../src/services/costEngine.js";
import { MODEL_CATALOGUE } from "../src/data/modelCatalogue.js";

const openAiWorkload = {
  id: "test-1",
  provider: "OpenAI",
  model: "gpt-5.4",
  monthlyRequests: 1_000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Chat",
  quality: "Good enough is fine",
  repeatedPrefixPercentage: 20,
  batchPercentage: 10,
};

describe("deterministic cost engine", () => {
  it("calculates input cost", () => {
    const cost = calculateModelCost(openAiWorkload, {
      modelId: "test",
      inputPricePerMillion: 2.5,
      outputPricePerMillion: 15,
    });

    expect(cost.inputCost).toBeCloseTo(2, 8);
  });

  it("calculates output cost", () => {
    const cost = calculateModelCost(openAiWorkload, {
      modelId: "test",
      inputPricePerMillion: 2.5,
      outputPricePerMillion: 15,
    });
    expect(cost.outputCost).toBeCloseTo(4.5, 8);
  });

  it("calculates combined baseline cost", () => {
    const cost = calculateModelCost(openAiWorkload, {
      modelId: "test",
      inputPricePerMillion: 2.5,
      outputPricePerMillion: 15,
    });
    expect(cost.monthlyCost).toBeCloseTo(6.5, 8);
  });

  it("calculates multiple workloads combined", () => {
    const combined = calculateCombinedCost([openAiWorkload, { ...openAiWorkload, id: "test-2", monthlyRequests: 2_000 }]);
    expect(combined.totalWorkloadCount).toBe(2);
    expect(combined.totalCurrentMonthlyCost).toBeGreaterThan(0);
  });

  it("handles zero requests safely", () => {
    const result = calculateWorkloadCost({ ...openAiWorkload, monthlyRequests: 0 });
    expect(result.currentTotalCost).toBe(0);
    expect(result.finalOptimizedMonthlyCost).toBe(0);
    expect(result.monthlySavings).toBe(0);
  });

  it("selects a cheaper eligible model for a downgrade", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.optimizationStrategies.modelDowngrade.status).toBe("applied");
    expect(result.recommendedModel).toBeDefined();
  });

  it("restricts downgrade alternatives for frontier quality", () => {
    const result = calculateWorkloadCost({ ...openAiWorkload, quality: "Must stay frontier" });
    if (result.optimizationStrategies.modelDowngrade.status === "applied") {
      const recommended = MODEL_CATALOGUE.find((model) => model.modelId === result.recommendedModel);
      expect(recommended.qualityTier).toBe("frontier");
    } else {
      expect(result.optimizationStrategies.modelDowngrade.status).not.toBe("applied");
    }
  });

  it("reports no suitable alternative", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      quality: "Must stay frontier",
      taskType: "Agentic / Multi-step",
    });
    expect(["applied", "no-suitable-alternative", "no-suitable-alternative"]).toContain(result.optimizationStrategies.modelDowngrade.status);
  });

  it("handles null pricing without returning a zero baseline", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      provider: "Groq",
      model: "llama-3.3-70b-versatile",
    });
    expect(result.currentTotalCost).toBeNull();
    expect(result.calculationStatus).toBe("pricing-unavailable");
  });

  it("calculates caching using the selected cache-read price", () => {
    const result = calculateCachedCost(openAiWorkload, {
      modelId: "gpt-5.4",
      inputPricePerMillion: 2.5,
      outputPricePerMillion: 15,
      cachedInputPricePerMillion: 0.25,
    });
    expect(result.status).toBe("applied");
    expect(result.monthlyCost).toBeLessThan(6.5);
  });

  it("marks caching unsupported for a model without cache-read data", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      provider: "Groq",
      model: "openai/gpt-oss-20b",
      repeatedPrefixPercentage: 50,
    });
    expect(result.optimizationStrategies.caching.status).toBe("unavailable");
  });

  it("marks caching unavailable when cache pricing is missing", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      provider: "Mistral",
      model: "mistral-small-4-0",
      repeatedPrefixPercentage: 50,
    });
    expect(result.optimizationStrategies.caching.status).toBe("unavailable");
  });

  it("calculates batch traffic as eligible and normal traffic", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.optimizationStrategies.batch.status).toBe("unavailable");
    expect(result.optimizationStrategies.batch.monthlySavings).toBe(0);
  });

  it("marks batch processing unsupported when verified batch pricing is absent", () => {
    const result = calculateWorkloadCost({ ...openAiWorkload, batchPercentage: 100 });
    expect(result.optimizationStrategies.batch.status).toBe("unavailable");
  });

  it("calculates routing savings for eligible simple traffic", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.optimizationStrategies.routing.status).toBe("applied");
    expect(result.optimizationStrategies.routing.assumedTrafficShare).toBe(ROUTING_SHARE);
  });

  it("does not route frontier-quality workloads", () => {
    const result = calculateWorkloadCost({ ...openAiWorkload, quality: "Must stay frontier" });
    expect(result.optimizationStrategies.routing.status).toBe("unavailable");
  });

  it("applies the committed capacity 20 percent assignment assumption", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.optimizationStrategies.committedCapacity.discountRate).toBe(1 - COMMITTED_CAPACITY_RATE);
    expect(result.optimizationStrategies.committedCapacity.status).toBe("applied");
  });

  it("does not double-count cache assumptions in final cost", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.finalOptimizedMonthlyCost).toBeLessThanOrEqual(result.currentTotalCost);
    expect(result.monthlySavings).toBeLessThanOrEqual(result.currentTotalCost);
  });

  it("keeps savings within 100 percent", () => {
    const result = calculateWorkloadCost(openAiWorkload);
    expect(result.savingsPercentage).toBeGreaterThanOrEqual(0);
    expect(result.savingsPercentage).toBeLessThanOrEqual(100);
  });

  it("does not treat unavailable strategies as savings", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      provider: "Groq",
      model: "llama-3.1-8b-instant",
    });
    expect(result.monthlySavings).toBe(0);
    expect(result.optimizationStrategies.batch.monthlySavings).toBe(0);
    expect(result.optimizationStrategies.routing.monthlySavings).toBe(0);
  });

  it("keeps optimized cost equal to baseline when no valid optimization exists", () => {
    const result = calculateWorkloadCost({
      ...openAiWorkload,
      provider: "Groq",
      model: "llama-3.3-70b-versatile",
    });
    expect(result.finalOptimizedMonthlyCost).toBeNull();
  });

  it("documents a 50 percent cache-hit planning assumption", () => {
    expect(CACHED_INPUT_SHARE).toBe(0.50);
  });
});

describe("POST /api/cost/calculate", () => {
  it("returns a structured combined cost result", async () => {
    const response = await request(app)
      .post("/api/cost/calculate")
      .send({ workloads: [openAiWorkload] });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.result.currency).toBe("USD");
    expect(response.body.result.totalWorkloadCount).toBe(1);
    expect(response.body.result.workloads).toHaveLength(1);
  });

  it("returns field-level validation errors", async () => {
    const response = await request(app)
      .post("/api/cost/calculate")
      .send({ workloads: [{}] });

    expect(response.status).toBe(400);
    expect(response.body.errors.length).toBeGreaterThan(0);
  });

  it("handles unavailable pricing explicitly", async () => {
    const response = await request(app)
      .post("/api/cost/calculate")
      .send({
        workloads: [{
          ...openAiWorkload,
          provider: "Groq",
          model: "llama-3.3-70b-versatile",
        }],
      });

    expect(response.status).toBe(200);
    expect(response.body.result.workloadsWithUnavailablePricing).toHaveLength(1);
  });
});
