import { afterEach, describe, expect, it, vi } from "vitest";
import { sendReportEmail } from "../src/services/emailService.js";

describe("transactional email service", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not send email in test mode", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "A".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({ status: "test_skipped", sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not claim delivery when email configuration is missing", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "B".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({
      status: "not_configured",
      sent: false,
      reason: "missing_configuration",
      missing: ["EMAIL_API_KEY"],
    });
  });

  it("sends the Resend API request and only reports acceptance when the API returns an ID", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");
    vi.stubEnv("APP_BASE_URL", "https://meterline.example");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "resend-message-id" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendReportEmail({
      email: "user@example.com",
      report: { publicId: "C".repeat(32), monthlySavings: 10, annualSavings: 120 },
    });
    expect(result).toEqual({ status: "accepted", sent: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer test-secret");
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(requestBody).toMatchObject({
      from: "Meterline <reports@example.com>",
      to: ["user@example.com"],
      subject: "Your Meterline LLM cost report",
    });
    expect(requestBody.text).toContain("https://meterline.example/report/");
  });

  it("does not claim acceptance from a successful HTTP response without a message ID", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "D".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({
      status: "failed",
      sent: false,
      reason: "provider_response_unconfirmed",
    });
  });

  it("logs safe provider failure metadata without response body, email, sender, or API key", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: "private error body with user@example.com", name: "validation_error" }),
      { status: 422 },
    )));

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "E".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({ status: "failed", sent: false, reason: "invalid_request" });
    expect(logError).toHaveBeenCalledOnce();
    const logged = JSON.stringify(logError.mock.calls);
    expect(logged).toContain("httpStatus");
    expect(logged).toContain("validation_error");
    expect(logged).not.toContain("private error body");
    expect(logged).not.toContain("user@example.com");
    expect(logged).not.toContain("reports@example.com");
    expect(logged).not.toContain("test-secret");
  });

  it("classifies Resend authentication failures without logging provider prose", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: "Invalid API key: test-secret" }),
      { status: 401 },
    )));

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "H".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({
      status: "failed",
      sent: false,
      reason: "authentication_rejected",
    });
    expect(JSON.stringify(logError.mock.calls)).not.toContain("test-secret");
  });

  it("classifies network resets and logs only the safe error code", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "Meterline <reports@example.com>");
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const networkError = new Error("reset while sending to user@example.com");
    networkError.code = "ECONNRESET";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(networkError));

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "I".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({ status: "failed", sent: false, reason: "network_error" });
    const logged = JSON.stringify(logError.mock.calls);
    expect(logged).toContain("ECONNRESET");
    expect(logged).not.toContain("reset while sending");
    expect(logged).not.toContain("user@example.com");
  });

  it("rejects malformed sender addresses before making a provider request", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("EMAIL_API_KEY", "test-secret");
    vi.stubEnv("EMAIL_FROM", "not a valid sender");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "F".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({ status: "invalid_sender", sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports mock mode without making a provider request", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_PROVIDER", "mock");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendReportEmail({
      email: "user@example.com",
      report: { publicId: "G".repeat(32), monthlySavings: 10, annualSavings: 120 },
    })).resolves.toEqual({ status: "mocked", sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
