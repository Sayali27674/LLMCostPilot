import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReportPage from "./ReportPage";

vi.mock("../services/api", () => ({
  fetchReport: vi.fn(),
  submitLead: vi.fn(),
}));

import { fetchReport, submitLead } from "../services/api";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  PieChart: ({ children }) => <div>{children}</div>,
  Pie: () => null,
  Cell: () => null,
  Tooltip: () => null,
  Legend: () => null,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
}));

const baseResult = {
  id: "report-1",
  publicId: "A".repeat(32),
  totalCurrentMonthlyCost: 100,
  totalOptimizedMonthlyCost: 30,
  totalMonthlySavings: 70,
  totalAnnualSavings: 840,
  overallSavingsPercentage: 70,
  totalWorkloadCount: 1,
  breakdownByStrategy: {
    modelDowngrade: 60,
    caching: 5,
    batch: 0,
    routing: 5,
    committedCapacity: 0,
  },
  workloads: [{
    workloadId: "workload-1",
    currentProvider: "OpenAI",
    currentModel: "gpt-5.4",
    calculationStatus: "calculated",
    monthlyRequests: 1000,
    monthlyInputTokens: 800000,
    monthlyOutputTokens: 300000,
    currentInputCost: 2,
    currentOutputCost: 4,
    currentTotalCost: 100,
    finalOptimizedMonthlyCost: 30,
    monthlySavings: 70,
    annualSavings: 840,
    savingsPercentage: 70,
    recommendedReason: "A cheaper eligible model was found.",
    topThreeAlternatives: [{
      modelId: "gpt-5.4-mini",
      displayName: "GPT-5.4 mini",
      provider: "OpenAI",
      modelTier: "mid-tier",
      qualityTier: "balanced",
      monthlyCost: 30,
      monthlySavings: 70,
      advantages: ["Lower catalogued token price."],
      limitations: ["Validate on representative prompts."],
    }],
  }],
  warnings: [],
  assumptions: ["Committed capacity is an assignment assumption."],
};

function renderReport(result = baseResult) {
  fetchReport.mockResolvedValue({ report: result });
  render(
    <MemoryRouter initialEntries={["/report/report-1"]}>
      <Routes>
        <Route path="/report/:id" element={<ReportPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ReportPage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    fetchReport.mockResolvedValue({ report: baseResult });
    submitLead.mockResolvedValue({ success: true, email: { status: "test_skipped", sent: false } });
  });

  it("shows correct headline figures", async () => {
    renderReport();
    expect((await screen.findAllByText("$100.00")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("$30.00")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("$840.00")).length).toBeGreaterThan(0);
  });

  it("shows workload breakdown and top-three model comparison", async () => {
    renderReport();
    expect(await screen.findByText(/OpenAI \/ gpt-5.4/)).toBeInTheDocument();
    expect(await screen.findByText("GPT-5.4 mini")).toBeInTheDocument();
  });

  it("shows unavailable pricing explicitly", async () => {
    renderReport({
      ...baseResult,
      workloadsWithUnavailablePricing: [{ workloadId: "workload-1", missingFields: ["inputPricePerMillion"] }],
      workloads: [{
        ...baseResult.workloads[0],
        calculationStatus: "pricing-unavailable",
        currentTotalCost: null,
        finalOptimizedMonthlyCost: null,
      }],
    });
    expect(await screen.findByText(/Public per-token pricing is unavailable/i)).toBeInTheDocument();
  });

  it("shows low-savings messaging honestly", async () => {
    renderReport({
      ...baseResult,
      totalMonthlySavings: 20,
      overallSavingsPercentage: 20,
    });
    expect(await screen.findByText(/setup appears relatively efficient/i)).toBeInTheDocument();
  });

  it("shows high-savings messaging", async () => {
    renderReport({
      ...baseResult,
      totalMonthlySavings: 1200,
      overallSavingsPercentage: 80,
    });
    expect(await screen.findByText(/committed-use capacity and routing gateways/i)).toBeInTheDocument();
  });

  it("shows a friendly 404 for a missing public report", async () => {
    fetchReport.mockRejectedValue({ response: { status: 404 } });
    render(
      <MemoryRouter initialEntries={["/report/unknown"]}>
        <Routes><Route path="/report/:id" element={<ReportPage />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Report not found")).toBeInTheDocument();
  });

  it("validates and submits the optional lead form", async () => {
    submitLead.mockResolvedValue({ success: true, email: { status: "accepted", sent: true } });
    renderReport();
    const email = await screen.findByLabelText("Email address");
    email.focus();
    expect(email).toBeRequired();
    fireEvent.change(email, { target: { value: "reader@example.com" } });
    fireEvent.click(screen.getByLabelText(/I understand my email/i));
    fireEvent.click(screen.getByRole("button", { name: /email me the report/i }));
    expect(await screen.findByText(/Resend accepted the email request/i)).toBeInTheDocument();
    expect(screen.queryByText("Your report link has been emailed.")).not.toBeInTheDocument();
    expect(submitLead).toHaveBeenCalledWith(expect.objectContaining({
      publicId: baseResult.publicId,
      email: "reader@example.com",
      privacyAcknowledged: true,
    }));
  });

  it("explains mock and test delivery statuses accurately", async () => {
    renderReport();
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "reader@example.com" } });
    fireEvent.click(screen.getByLabelText(/I understand my email/i));
    fireEvent.click(screen.getByRole("button", { name: /email me the report/i }));
    expect(await screen.findByText(/Test mode intentionally skipped sending email/i)).toBeInTheDocument();
  });

  it("shows lead submission failures without hiding the report", async () => {
    submitLead.mockRejectedValue({ response: { data: { message: "Could not save your request." } } });
    renderReport();
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "reader@example.com" } });
    fireEvent.click(screen.getByLabelText(/I understand my email/i));
    fireEvent.click(screen.getByRole("button", { name: /email me the report/i }));
    expect(await screen.findByText("Could not save your request.")).toBeInTheDocument();
    expect(screen.getByText("LLM cost analysis")).toBeInTheDocument();
  });

  it("allows skipping lead capture", async () => {
    renderReport();
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
    expect(screen.getByText(/No email requested/i)).toBeInTheDocument();
    expect(submitLead).not.toHaveBeenCalled();
  });

  it("copies the public report URL", async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    renderReport();
    fireEvent.click(await screen.findByRole("button", { name: /copy report link/i }));
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(await screen.findByText(/Shareable report link copied/i)).toBeInTheDocument();
  });
});
