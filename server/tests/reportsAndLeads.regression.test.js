import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fakeDatabase, fakePrisma } = vi.hoisted(() => {
  const fakeDatabase = { reports: [] };
  const fakePrisma = {
    report: {
      create: vi.fn(async ({ data }) => {
        // Simulate realistic delay for database insert
        await new Promise(resolve => setTimeout(resolve, 50));
        const record = {
          id: `internal-${fakeDatabase.reports.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        fakeDatabase.reports.push(record);
        return record;
      }),
      findUnique: vi.fn(async ({ where, select }) => {
        const record = fakeDatabase.reports.find((item) =>
          where.publicId ? item.publicId === where.publicId
            : item.id === where.id,
        );
        if (!record || !select) return record || null;
        return Object.fromEntries(Object.keys(select)
          .filter((key) => select[key])
          .map((key) => [key, record[key]]));
      }),
    },
    lead: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }) => {
        await new Promise(resolve => setTimeout(resolve, 10));
        return { id: "lead-1", ...data };
      }),
    },
  };
  return { fakeDatabase, fakePrisma };
});

vi.mock("../src/db/prisma.js", () => ({ default: fakePrisma }));
vi.mock("../src/services/emailService.js", () => ({
  sendReportEmail: vi.fn().mockResolvedValue({ status: "test_skipped" }),
}));

import app from "../app.js";

const workload = {
  id: "workload-1",
  provider: "OpenAI",
  model: "gpt-5.4",
  monthlyRequests: 10000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Chat",
  quality: "Good enough is fine",
  repeatedPrefixPercentage: 25,
  batchPercentage: 10,
};

describe("POST /api/reports regression tests", () => {
  beforeEach(() => {
    fakeDatabase.reports.length = 0;
    vi.clearAllMocks();
  });

  it("completes report creation without connection reset under normal load", async () => {
    const response = await request(app).post("/api/reports").send({
      workloads: [workload],
    });
    expect(response.status).toBe(201);
    expect(response.body.report.publicId).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("handles multiple concurrent report requests without connection errors", async () => {
    const requests = Array(5).fill(null).map(() =>
      request(app).post("/api/reports").send({
        workloads: [workload],
      })
    );

    const responses = await Promise.all(requests);
    responses.forEach((response) => {
      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.report.publicId).toMatch(/^[A-Za-z0-9_-]{32}$/);
    });

    expect(responses).toHaveLength(5);
  });

  it("maintains backend availability after handling errors", async () => {
    // First, attempt an invalid request
    const invalid = await request(app).post("/api/reports").send({
      workloads: [{ ...workload, provider: "InvalidProvider" }],
    });
    expect(invalid.status).toBe(400);

    // Then verify the backend is still responsive
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);

    // And can still create reports
    const valid = await request(app).post("/api/reports").send({
      workloads: [workload],
    });
    expect(valid.status).toBe(201);
  });

  it("responds with structured errors when persistence fails", async () => {
    fakePrisma.report.create.mockRejectedValueOnce(
      new Error("ECONNREFUSED - PostgreSQL connection failed")
    );

    const response = await request(app).post("/api/reports").send({
      workloads: [workload],
    });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("REPORT_STORAGE_UNAVAILABLE");
    expect(response.body.success).toBe(false);
  });

  it("logs persistence errors with diagnostic information", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    fakePrisma.report.create.mockRejectedValueOnce(
      new Error("P1000 - Authentication failed")
    );

    await request(app).post("/api/reports").send({
      workloads: [workload],
    });

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Report persistence failed"),
      expect.stringContaining("P1000")
    );
    consoleErrorSpy.mockRestore();
  });
});
