import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReportPage from "./ReportPage";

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
  sessionStorage.setItem("llm-cost-optimizer-result", JSON.stringify(result));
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
  });

  it("shows correct headline figures", () => {
    renderReport();
    expect(screen.getAllByText("$100.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$30.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$840.00").length).toBeGreaterThan(0);
  });

  it("shows workload breakdown and top-three model comparison", () => {
    renderReport();
    expect(screen.getByText(/OpenAI \/ gpt-5.4/)).toBeInTheDocument();
    expect(screen.getByText("GPT-5.4 mini")).toBeInTheDocument();
  });

  it("shows unavailable pricing explicitly", () => {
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
    expect(screen.getByText(/Public per-token pricing is unavailable/i)).toBeInTheDocument();
  });

  it("shows low-savings messaging honestly", () => {
    renderReport({
      ...baseResult,
      totalMonthlySavings: 20,
      overallSavingsPercentage: 20,
    });
    expect(screen.getByText(/setup appears relatively efficient/i)).toBeInTheDocument();
  });

  it("shows high-savings messaging", () => {
    renderReport({
      ...baseResult,
      totalMonthlySavings: 1200,
      overallSavingsPercentage: 80,
    });
    expect(screen.getByText(/committed-use capacity and routing gateways/i)).toBeInTheDocument();
  });
});
