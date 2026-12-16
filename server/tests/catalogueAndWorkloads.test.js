import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../app.js";

const validWorkload = {
  provider: "OpenAI",
  model: "gpt-5.4",
  monthlyRequests: 100000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Chat",
  quality: "Must stay frontier",
  repeatedPrefixPercentage: 25,
  batchPercentage: 10,
};

describe("model catalogue API", () => {
  it("returns supported providers and sourced catalogue entries", async () => {
    const response = await request(app).get("/api/models");

    expect(response.status).toBe(200);
    expect(response.body.providers).toEqual(expect.arrayContaining([
      "OpenAI",
      "Anthropic",
      "Google Gemini",
      "Mistral",
      "DeepSeek",
      "Groq",
    ]));
    expect(response.body.models.length).toBeGreaterThan(10);
    expect(response.body.models.every((model) => model.sourceUrl && model.lastVerified)).toBe(true);
    expect(response.body.models.find((model) => model.modelId === "llama-3.3-70b-versatile").inputPricePerMillion).toBeNull();
  });

  it("returns only models for a provider, accepting its URL slug", async () => {
    const response = await request(app).get("/api/models/google-gemini");

    expect(response.status).toBe(200);
    expect(response.body.provider).toBe("Google Gemini");
    expect(response.body.models.length).toBeGreaterThan(0);
    expect(response.body.models.every((model) => model.provider === "Google Gemini")).toBe(true);
  });

  it("returns a helpful not-found response for an unknown provider", async () => {
    const response = await request(app).get("/api/models/not-a-provider");

    expect(response.status).toBe(404);
    expect(response.body.message).toMatch(/supported providers/i);
  });
});

describe("POST /api/workloads/validate", () => {
  it("accepts a valid workload", async () => {
    const response = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [validWorkload] });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.workloads).toEqual([validWorkload]);
  });

  describe("POST /api/workloads/estimate", () => {
    it("returns deterministic current and alternative monthly costs", async () => {
      const response = await request(app)
        .post("/api/workloads/estimate")
        .send({ workloads: [validWorkload] });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.estimate.currency).toBe("USD");
      expect(response.body.estimate.monthlyCost).toBeGreaterThan(0);
      expect(response.body.estimate.workloads).toHaveLength(1);
      expect(response.body.estimate.workloads[0].batchDiscountApplied).toBe(false);
      expect(response.body.estimate.workloads[0].alternatives.length).toBeGreaterThan(0);
    });

    it("marks a model as unavailable when public per-token pricing is missing", async () => {
      const response = await request(app)
        .post("/api/workloads/estimate")
        .send({
          workloads: [{
            ...validWorkload,
            provider: "Groq",
            model: "llama-3.3-70b-versatile",
          }],
        });

      expect(response.status).toBe(200);
      expect(response.body.estimate.workloads[0].pricingUnavailable).toBe(true);
      expect(response.body.estimate.workloads[0].current).toBeNull();
    });
  });

  it("reports missing required fields", async () => {
    const response = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{}] });

    expect(response.status).toBe(400);
    expect(response.body.errors.some((issue) => issue.field === "workloads.0.provider")).toBe(true);
    expect(response.body.errors.some((issue) => issue.field === "workloads.0.inputTokens")).toBe(true);
  });

  it("rejects negative token counts", async () => {
    const response = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{ ...validWorkload, inputTokens: -1 }] });

    expect(response.status).toBe(400);
    expect(response.body.errors.some((issue) => issue.field === "workloads.0.inputTokens")).toBe(true);
  });

  it("rejects percentages above 100", async () => {
    const response = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{ ...validWorkload, batchPercentage: 101 }] });

    expect(response.status).toBe(400);
    expect(response.body.errors.some((issue) => issue.field === "workloads.0.batchPercentage")).toBe(true);
  });

  it("rejects a model that does not belong to the provider", async () => {
    const response = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{ ...validWorkload, model: "claude-opus-5-5" }] });

    expect(response.status).toBe(400);
    expect(response.body.errors.some((issue) => issue.field === "workloads.0.model")).toBe(true);
  });

  it("rejects incorrect number types and unreasonably large values", async () => {
    const wrongType = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{ ...validWorkload, inputTokens: "800" }] });
    const tooLarge = await request(app)
      .post("/api/workloads/validate")
      .send({ workloads: [{ ...validWorkload, monthlyRequests: 100000001 }] });

    expect(wrongType.status).toBe(400);
    expect(wrongType.body.errors.some((issue) => issue.field === "workloads.0.inputTokens")).toBe(true);
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.errors.some((issue) => issue.field === "workloads.0.monthlyRequests")).toBe(true);
  });
});
