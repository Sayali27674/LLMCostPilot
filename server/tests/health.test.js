import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../app.js";

describe("GET /api/health", () => {
  it("returns the API health response", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "LLM Cost Optimizer API is running",
    });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    expect(response.headers["cross-origin-opener-policy"]).toBe("same-origin");
  });

  it("does not reflect query strings from unknown routes", async () => {
    const response = await request(app).get("/missing?token=private-value");

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Route not found.");
    expect(JSON.stringify(response.body)).not.toContain("private-value");
  });

  it("does not allow an unconfigured cross-origin request", async () => {
    const response = await request(app)
      .get("/api/health")
      .set("Origin", "https://untrusted.example");

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns a safe error for malformed JSON without stopping the server", async () => {
    const malformed = await request(app)
      .post("/api/intake/parse")
      .set("Content-Type", "application/json")
      .send("{");

    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ success: false, message: "Invalid request body." });
    expect(JSON.stringify(malformed.body)).not.toContain("SyntaxError");
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
});
