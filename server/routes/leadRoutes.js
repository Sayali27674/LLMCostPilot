import { Router } from "express";
import { z } from "zod";
import prisma from "../src/db/prisma.js";
import { sendReportEmail } from "../src/services/emailService.js";

const router = Router();
const submissionsByIp = new Map();
const SPEND_BANDS = [
  "Less than $100/month",
  "$100–$500/month",
  "$500–$1,000/month",
  "$1,000–$5,000/month",
  "More than $5,000/month",
  "Not sure",
];

const leadSchema = z.object({
  publicId: z.string().regex(/^[A-Za-z0-9_-]{32}$/),
  email: z.string().trim().email().max(254),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  jobRole: z.string().trim().max(120).optional().or(z.literal("")),
  monthlySpendBand: z.enum(SPEND_BANDS).optional(),
  privacyAcknowledged: z.literal(true, {
    error: "Please acknowledge that your email will be used to send the requested report link.",
  }),
}).transform((input) => ({
  ...input,
  email: input.email.toLowerCase(),
  company: input.company || null,
  jobRole: input.jobRole || null,
}));

function allowSubmission(ip) {
  const now = Date.now();
  const entry = submissionsByIp.get(ip);
  if (!entry || now - entry.startedAt >= 15 * 60_000) {
    submissionsByIp.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count += 1;
  return true;
}

router.post("/", async (request, response) => {
  const validation = leadSchema.safeParse(request.body);
  if (!validation.success) {
    return response.status(400).json({
      success: false,
      message: "Please check the contact details and privacy acknowledgement.",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const ip = request.ip || request.socket?.remoteAddress || "unknown";
  if (!allowSubmission(ip)) {
    return response.status(429).json({
      success: false,
      message: "Too many report-email requests. Please try again later.",
    });
  }

  try {
    const report = await prisma.report.findUnique({
      where: { publicId: validation.data.publicId },
      select: {
        id: true,
        publicId: true,
        monthlySavings: true,
        annualSavings: true,
      },
    });
    if (!report) {
      return response.status(404).json({
        success: false,
        message: "The report could not be found.",
      });
    }

    const existingLead = await prisma.lead.findUnique({
      where: { reportId: report.id },
      select: { id: true },
    });
    if (existingLead) {
      return response.status(409).json({
        success: false,
        message: "A report email has already been requested for this report.",
      });
    }

    await prisma.lead.create({
      data: {
        reportId: report.id,
        email: validation.data.email,
        company: validation.data.company,
        jobRole: validation.data.jobRole,
        monthlySpendBand: validation.data.monthlySpendBand || null,
        privacyAcknowledged: validation.data.privacyAcknowledged,
      },
    });

    let email;
    try {
      email = await sendReportEmail({
        email: validation.data.email,
        report: {
          publicId: report.publicId,
          monthlySavings: Number(report.monthlySavings),
          annualSavings: Number(report.annualSavings),
        },
      });
    } catch {
      console.error("[email] Unexpected transactional email failure", {
        provider: process.env.EMAIL_PROVIDER === "resend" ? "resend" : "other",
        reason: "unexpected_service_error",
      });
      email = { status: "failed", sent: false };
    }

    return response.status(201).json({
      success: true,
      message: "Your report request was saved.",
      email,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return response.status(409).json({
        success: false,
        message: "A report email has already been requested for this report.",
      });
    }
    console.error("Lead submission could not be processed.");
    return response.status(503).json({
      success: false,
      message: "Your request could not be saved right now. Please try again later.",
    });
  }
});

export function resetLeadRateLimitForTests() {
  submissionsByIp.clear();
}

export default router;
