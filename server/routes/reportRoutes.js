import { Router } from "express";
import { z } from "zod";
import { workloadsRequestSchema } from "../validators/workloadValidator.js";
import {
  createPersistentReport,
  getPersistentPublicReport,
} from "../src/services/reportService.js";

const router = Router();

router.post("/", async (request, response) => {
  const validation = workloadsRequestSchema.safeParse(request.body);
  if (!validation.success) {
    return response.status(400).json({
      success: false,
      message: "Please correct the workload fields listed below.",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const report = await createPersistentReport(validation.data.workloads);
    return response.status(201).json({
      success: true,
      report,
      reportUrl: `${(process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/+$/, "")}/report/${report.publicId}`,
    });
5656  } catch (error) {
    console.error("Report persistence failed:", error?.code || error?.message || error);
    return response.status(503).json({
      success: false,
      code: "REPORT_STORAGE_UNAVAILABLE",
      message: "The analysis was calculated but could not be saved. Please try again later.",
    });
  }
});

router.get("/:publicId/og-image", async (request, response) => {
  const publicIdSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
  if (!publicIdSchema.safeParse(request.params.publicId).success) {
    return response.status(404).send("Not found");
  }

  try {
    const report = await getPersistentPublicReport(request.params.publicId);
    if (!report) return response.status(404).send("Not found");
    const monthly = `$${report.monthlySavings.toFixed(2)}`;
    const annual = `$${report.annualSavings.toFixed(2)}`;
    const svgEscape = (value) => value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;",
    })[character]);
    response.set({
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    });
    return response.send(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#f5f8f8"/><rect x="70" y="70" width="1060" height="490" rx="28" fill="#ffffff" stroke="#dfe7e9"/><text x="120" y="165" fill="#087f77" font-family="Arial,sans-serif" font-size="24" font-weight="700">METERLINE</text><text x="120" y="245" fill="#10233f" font-family="Arial,sans-serif" font-size="42" font-weight="700">LLM cost report</text><text x="120" y="340" fill="#68768a" font-family="Arial,sans-serif" font-size="24">Estimated monthly savings</text><text x="120" y="425" fill="#087f77" font-family="Arial,sans-serif" font-size="64" font-weight="700">${svgEscape(monthly)}</text><text x="120" y="490" fill="#68768a" font-family="Arial,sans-serif" font-size="24">Estimated annual savings: ${svgEscape(annual)}</text></svg>`);
  } catch {
    return response.status(503).send("Report image temporarily unavailable");
  }
});

router.get("/:publicId", async (request, response) => {
  try {
    const report = await getPersistentPublicReport(request.params.publicId);
    if (!report) return response.status(404).json({ success: false, message: "Report not found." });
    return response.json({ success: true, report });
  } catch {
    return response.status(503).json({
      success: false,
      message: "The report could not be loaded right now.",
    });
  }
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderReportNotFound() {
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Report not found | Meterline</title></head><body><main><h1>Report not found</h1><p>This shareable report may have been removed or the link may be incorrect.</p><a href=\"/calculator\">Create a workload analysis</a></main></body></html>";
}

export function renderReportUnavailable() {
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Report unavailable | Meterline</title></head><body><main><h1>Report temporarily unavailable</h1><p>Please try again later.</p></main></body></html>";
}

export function renderPublicReportHtml(report) {
  const baseUrl = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/+$/, "");
  const url = `${baseUrl}/report/${encodeURIComponent(report.publicId)}`;
  const interactiveUrl = `${baseUrl}/app/report/${encodeURIComponent(report.publicId)}`;
  const image = `${baseUrl}/api/reports/${encodeURIComponent(report.publicId)}/og-image`;
  const title = "Meterline LLM Cost Report";
  const description = `Estimated monthly savings of $${report.monthlySavings.toFixed(2)} and annual savings of $${report.annualSavings.toFixed(2)}.`;
  const workloads = report.workloads.map((workload) => (
    `<li><strong>${escapeHtml(workload.taskType || "Workload")}</strong> — ${escapeHtml(workload.provider || "Provider unavailable")} / ${escapeHtml(workload.model || "Model unavailable")}; current ${workload.currentTotalCost == null ? "pricing unavailable" : `$${Number(workload.currentTotalCost).toFixed(2)}`} monthly</li>`
  )).join("");
  const assumptions = report.assumptions.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(url)}"><meta property="og:type" content="article"><meta property="og:title" content="${title}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(url)}"><meta property="og:image" content="${escapeHtml(image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${escapeHtml(image)}"><style>body{font-family:Arial,sans-serif;background:#f8fafb;color:#10233f;margin:0;padding:40px 20px}main{max-width:900px;margin:auto;background:#fff;border:1px solid #dfe7e9;border-radius:16px;padding:32px}h1{font-size:36px}.metrics{display:flex;flex-wrap:wrap;gap:14px}.metrics article{background:#f5f8fc;padding:18px;border-radius:10px;flex:1;min-width:170px}.metrics strong{display:block;font-size:25px;margin-top:8px}.muted{color:#68768a}li{margin:12px 0}</style></head><body><main><p style="color:#087f77;font-weight:bold;letter-spacing:2px">METERLINE</p><h1>LLM cost analysis</h1><p class="muted">Report generated ${escapeHtml(new Date(report.createdAt).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" }))}</p><section class="metrics"><article>Current monthly spend<strong>$${report.currentMonthlyCost.toFixed(2)}</strong></article><article>Optimized monthly spend<strong>$${report.optimizedMonthlyCost.toFixed(2)}</strong></article><article>Monthly savings<strong>$${report.monthlySavings.toFixed(2)}</strong></article><article>Annual savings<strong>$${report.annualSavings.toFixed(2)}</strong></article></section><h2>Workloads</h2><ul>${workloads}</ul><h2>Calculation assumptions</h2><ul>${assumptions}</ul><p class="muted">Estimates use the model pricing snapshot and assumptions shown. They are not a guarantee of future savings.</p><p><a href="${escapeHtml(interactiveUrl)}">Open the interactive report and optional email form</a> · <a href="/calculator">Create an analysis</a></p></main></body></html>`;
}

export default router;
