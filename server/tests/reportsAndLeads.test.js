import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fakeDatabase, fakePrisma, sendReportEmail } = vi.hoisted(() => {
  const fakeDatabase = { reports: [], leads: [] };
  const fakePrisma = {
    report: {
      create: vi.fn(async ({ data }) => {
        const record = {
          id: `internal-${fakeDatabase.reports.length + 1}`,
          createdAt: new Date("2026-12-17T08:00:00.000Z"),
          updatedAt: new Date("2026-12-17T08:00:00.000Z"),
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
      findUnique: vi.fn(async ({ where }) =>
        fakeDatabase.leads.find((item) => item.reportId === where.reportId) || null),
      create: vi.fn(async ({ data }) => {
        if (fakeDatabase.leads.some((item) => item.reportId === data.reportId)) {
          const error = new Error("unique constraint");
          error.code = "P2002";
          throw error;
        }
        const record = { id: `private-lead-${fakeDatabase.leads.length + 1}`, ...data };
        fakeDatabase.leads.push(record);
        return record;
      }),
    },
  };
  const sendReportEmail = vi.fn();
  return { fakeDatabase, fakePrisma, sendReportEmail };
});

vi.mock("../src/db/prisma.js", () => ({ default: fakePrisma }));
vi.mock("../src/services/emailService.js", () => ({ sendReportEmail }));

import app from "../app.js";
import { resetLeadRateLimitForTests } from "../routes/leadRoutes.js";

const workload = {
  id: "client-workload-id",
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

function parseSvg(response, callback) {
  let body = "";
  response.setEncoding("utf8");
  response.on("data", (chunk) => { body += chunk; });
  response.on("end", () => callback(null, body));
}

async function createReport(overrides = {}) {
  return request(app).post("/api/reports").send({
    workloads: [workload],
    currentMonthlyCost: 0.01,
    monthlySavings: 999999,
    ...overrides,
  });
}

describe("report persistence and sharing API", () => {
  beforeEach(() => {
    fakeDatabase.reports.length = 0;
    fakeDatabase.leads.length = 0;
    vi.clearAllMocks();
    sendReportEmail.mockResolvedValue({ status: "test_skipped", sent: false });
    resetLeadRateLimitForTests();
  });

  it("saves a valid report and recalculates financial results server-side", async () => {
    const response = await createReport();
    expect(response.status).toBe(201);
    expect(response.body.report.publicId).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(response.body.report.currentMonthlyCost).toBeGreaterThan(0);
    expect(response.body.report.monthlySavings).not.toBe(999999);
    expect(fakeDatabase.reports).toHaveLength(1);
  });

  it("rejects invalid report input", async () => {
    const response = await request(app).post("/api/reports").send({ workloads: [{}] });
    expect(response.status).toBe(400);
    expect(response.body.errors.length).toBeGreaterThan(0);
  });

  it("generates unique unpredictable public IDs", async () => {
    const first = await createReport();
    const second = await createReport();
    expect(first.body.report.publicId).not.toBe(second.body.report.publicId);
    expect(first.body.report.publicId).not.toBe(fakeDatabase.reports[0].id);
  });

  it("retrieves a sanitized report without internal IDs or lead data", async () => {
    const created = await createReport();
    const internalId = fakeDatabase.reports[0].id;
    fakeDatabase.reports[0].resultData.privateEmail = "private@example.com";
    fakeDatabase.reports[0].resultData.privateCompany = "Private Company";
    fakeDatabase.leads.push({ id: "lead-secret", reportId: internalId, email: "private@example.com", company: "Private Company" });

    const response = await request(app).get(`/api/reports/${created.body.report.publicId}`);
    expect(response.status).toBe(200);
    expect(response.body.report.publicId).toBe(created.body.report.publicId);
    expect(response.body.report.workloads[0].currentModel).toBe(workload.model);
    expect(response.body.report.workloads[0].finalOptimizedMonthlyCost).toBeTypeOf("number");
    expect(response.body.report.id).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain(internalId);
    expect(JSON.stringify(response.body)).not.toContain("private@example.com");
    expect(JSON.stringify(response.body)).not.toContain("Private Company");
    expect(JSON.stringify(response.body)).not.toContain("lead-secret");
  });

  it("returns 404 for a missing report", async () => {
    const response = await request(app).get("/api/reports/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(response.status).toBe(404);
  });

  it("returns a structured 413 for oversized requests and keeps serving requests", async () => {
    const oversized = await request(app).post("/api/reports").send({ value: "x".repeat(34 * 1024) });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ success: false, message: "Request body is too large." });
    expect((await request(app).get("/api/health")).status).toBe(200);
  });

  it("renders crawler-readable metadata and a public report page", async () => {
    const created = await createReport();
    const response = await request(app).get(`/report/${created.body.report.publicId}`);
    expect(response.status).toBe(200);
    expect(response.text).toContain('property="og:title"');
    expect(response.text).toContain('name="twitter:card"');
    expect(response.text).toContain("/api/reports/");
    expect(response.text).not.toContain("internal-1");
  });

  it("returns a dynamic privacy-safe Open Graph image", async () => {
    const created = await createReport();
    const response = await request(app)
      .get(`/api/reports/${created.body.report.publicId}/og-image`)
      .buffer(true)
      .parse(parseSvg);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("image/svg+xml");
    expect(response.body).toContain("METERLINE");
    expect(response.body).not.toContain("@");
  });
});

describe("POST /api/leads", () => {
  beforeEach(() => {
    fakeDatabase.reports.length = 0;
    fakeDatabase.leads.length = 0;
    vi.clearAllMocks();
    sendReportEmail.mockResolvedValue({ status: "test_skipped", sent: false });
    resetLeadRateLimitForTests();
  });

  async function reportAndLead(payload = {}) {
    const report = await createReport();
    const response = await request(app).post("/api/leads").send({
      publicId: report.body.report.publicId,
      email: "User@Example.com",
      privacyAcknowledged: true,
      ...payload,
    });
    return { report, response };
  }

  it("saves a valid lead and returns only email delivery status", async () => {
    const { response } = await reportAndLead({ company: "Example Corp", jobRole: "Engineer" });
    expect(response.status).toBe(201);
    expect(response.body.email.status).toBe("test_skipped");
    expect(JSON.stringify(response.body)).not.toContain("User@Example.com");
    expect(fakeDatabase.leads[0].email).toBe("user@example.com");
    expect(fakeDatabase.leads[0].privacyAcknowledged).toBe(true);
  });

  it("rejects invalid email addresses", async () => {
    const { response } = await reportAndLead({ email: "not-an-email" });
    expect(response.status).toBe(400);
  });

  it("rejects leads for nonexistent reports", async () => {
    const response = await request(app).post("/api/leads").send({
      publicId: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      email: "user@example.com",
      privacyAcknowledged: true,
    });
    expect(response.status).toBe(404);
  });

  it("allows only one lead submission per report", async () => {
    const report = await createReport();
    const payload = {
      publicId: report.body.report.publicId,
      email: "user@example.com",
      privacyAcknowledged: true,
    };
    expect((await request(app).post("/api/leads").send(payload)).status).toBe(201);
    const duplicate = await request(app).post("/api/leads").send(payload);
    expect(duplicate.status).toBe(409);
  });

  it("rate limits lead submissions", async () => {
    const report = await createReport();
    const payload = {
      publicId: report.body.report.publicId,
      email: "user@example.com",
      privacyAcknowledged: true,
    };
    for (let index = 0; index < 5; index += 1) {
      await request(app).post("/api/leads").send(payload);
    }
    const response = await request(app).post("/api/leads").send(payload);
    expect(response.status).toBe(429);
  });

  it("retains lead storage if email delivery fails", async () => {
    sendReportEmail.mockResolvedValue({ status: "failed", sent: false });
    const { response } = await reportAndLead();
    expect(response.status).toBe(201);
    expect(response.body.email).toEqual({ status: "failed", sent: false });
    expect(fakeDatabase.leads).toHaveLength(1);
  });
});
