function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isValidSender(value) {
  const match = value.match(/^(?:[^<>]*<)?([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>?$/);
  return Boolean(match);
}

function logEmailFailure(reason, details = {}) {
  console.error("[email] Resend request failed", {
    provider: "resend",
    reason,
    ...details,
  });
}

function classifyProviderFailure(status) {
  if (status === 401) return "authentication_rejected";
  if (status === 403) return "sender_not_authorized";
  if (status === 422) return "invalid_request";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "provider_unavailable";
  return "provider_rejected";
}

function safeProviderErrorType(value) {
  const allowedTypes = new Set([
    "application_error",
    "concurrent_idempotent_requests",
    "invalid_from_address",
    "invalid_idempotency_key",
    "missing_api_key",
    "not_found",
    "rate_limit_exceeded",
    "restricted_api_key",
    "validation_error",
  ]);
  return allowedTypes.has(value) ? value : undefined;
}

function classifyNetworkFailure(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "timeout";
  if (["ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(error?.code)) {
    return "network_error";
  }
  return "request_error";
}

export async function sendReportEmail({ email, report }) {
  if (process.env.NODE_ENV === "test") {
    return { status: "test_skipped", sent: false };
  }

  const provider = process.env.EMAIL_PROVIDER;
  if (!provider) {
    return { status: "not_configured", sent: false, reason: "provider_not_set" };
  }
  if (provider === "mock") return { status: "mocked", sent: false };
  if (provider !== "resend") {
    return { status: "unsupported_provider", sent: false };
  }

  const missing = ["EMAIL_API_KEY", "EMAIL_FROM"]
    .filter((name) => !process.env[name]);
  if (missing.length) {
    return { status: "not_configured", sent: false, reason: "missing_configuration", missing };
  }

  const apiKey = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!isValidSender(from)) {
    return { status: "invalid_sender", sent: false };
  }

  const baseUrl = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/+$/, "");
  const reportUrl = `${baseUrl}/report/${encodeURIComponent(report.publicId)}`;
  const monthly = Number(report.monthlySavings || 0).toFixed(2);
  const annual = Number(report.annualSavings || 0).toFixed(2);
  const safeUrl = escapeHtml(reportUrl);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Your Meterline LLM cost report",
        html: `<main style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#10233f"><h1>Meterline</h1><p>Thank you for analyzing your LLM workload.</p><p>Your estimated monthly savings: <strong>$${monthly}</strong><br/>Estimated annual savings: <strong>$${annual}</strong></p><p><a href="${safeUrl}" style="display:inline-block;background:#10233f;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none">View your report</a></p><p>If the button does not work, copy this link: <a href="${safeUrl}">${safeUrl}</a></p></main>`,
        text: `Thank you for using Meterline. Estimated monthly savings: $${monthly}. Estimated annual savings: $${annual}. View your report: ${reportUrl}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const reason = classifyProviderFailure(response.status);
      const providerError = await response.json().catch(() => null);
      const providerErrorType = safeProviderErrorType(providerError?.name);
      logEmailFailure(reason, {
        httpStatus: response.status,
        providerErrorType,
      });
      return { status: "failed", sent: false, reason };
    }

    const providerResponse = await response.json().catch(() => null);
    if (typeof providerResponse?.id !== "string" || !providerResponse.id) {
      logEmailFailure("provider_response_unconfirmed", { httpStatus: response.status });
      return { status: "failed", sent: false, reason: "provider_response_unconfirmed" };
    }

    return { status: "accepted", sent: true };
  } catch (error) {
    const reason = classifyNetworkFailure(error);
    logEmailFailure(reason, {
      errorCode: ["ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(error?.code)
        ? error.code
        : undefined,
    });
    return { status: "failed", sent: false, reason };
  }
}
