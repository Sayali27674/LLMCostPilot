import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalculatorPage from "./CalculatorPage";

vi.mock("../services/api", () => ({
  fetchModelCatalogue: vi.fn(),
  calculateCosts: vi.fn(),
  parseWorkloadDescription: vi.fn(),
}));

import { calculateCosts, fetchModelCatalogue, parseWorkloadDescription } from "../services/api";

const modelCatalogue = {
  success: true,
  providers: ["OpenAI"],
  models: [{
    provider: "OpenAI",
    modelId: "gpt-5.4-mini",
    displayName: "GPT-5.4 mini",
    inputPricePerMillion: 0.75,
  }],
};

describe("CalculatorPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    fetchModelCatalogue.mockResolvedValue(modelCatalogue);
  });

  it("adds and removes workload lines", () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    fireEvent.click(screen.getByRole("button", { name: /add workload/i }));
    expect(screen.getByText("Workload 2")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /remove/i })[1]);
    expect(screen.queryByText("Workload 2")).not.toBeInTheDocument();
  });

  it("shows required field validation", async () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.click(screen.getByRole("button", { name: /calculate costs/i }));
    expect(screen.getAllByText("This field is required.").length).toBeGreaterThan(0);
  });

  it("loads providers and models from the backend catalogue", async () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.change(screen.getByLabelText("Current provider"), { target: { value: "OpenAI" } });
    expect(await screen.findByRole("option", { name: "GPT-5.4 mini" })).toBeInTheDocument();
    expect(fetchModelCatalogue).toHaveBeenCalledOnce();
  });

  it("shows AI extraction fallback when intake fails", async () => {
    parseWorkloadDescription.mockRejectedValue({
      response: {
        data: {
          message: "The AI provider is temporarily rate-limited. Use manual entry or retry later.",
          providerDiagnostic: { httpStatus: 429, errorCode: "rate_limit_exceeded" },
          manualFallback: true,
        },
      },
    });
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.change(screen.getByLabelText("Workload description"), {
      target: { value: "We run a support chatbot with 40000 monthly requests and 2000 input tokens." },
    });
    fireEvent.click(screen.getByRole("button", { name: /analyze workload/i }));
    expect(await screen.findByText(/temporarily rate-limited/i)).toBeInTheDocument();
    expect(screen.getByText(/Provider response: HTTP 429 \(rate_limit_exceeded\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /use manual entry/i })).toBeInTheDocument();
  });

  it("opens manual entry without AI", async () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.click(screen.getByRole("button", { name: /enter manually instead/i }));
    expect(screen.queryByLabelText("Workload description")).not.toBeInTheDocument();
  });

  it("submits valid workloads and shows cost estimates", async () => {
    calculateCosts.mockResolvedValue({
      success: true,
      result: {
        id: "report-test",
        monthlyCost: 1.25,
        totalCurrentMonthlyCost: 1.25,
        totalOptimizedMonthlyCost: 1,
        totalMonthlySavings: 0.25,
        workloads: [{
          workloadId: "workload-1",
          provider: "OpenAI",
          currentProvider: "OpenAI",
          currentModel: "gpt-5.4-mini",
          calculationStatus: "calculated",
          currentTotalCost: 1.25,
          finalOptimizedMonthlyCost: 1,
          savingsPercentage: 20,
        }],
        assumptions: ["Test assumptions."],
      },
    });
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);

    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.change(screen.getByLabelText("Current provider"), { target: { value: "OpenAI" } });
    await screen.findByRole("option", { name: "GPT-5.4 mini" });
    fireEvent.change(screen.getByLabelText("Current model"), { target: { value: "gpt-5.4-mini" } });
    fireEvent.change(screen.getByLabelText("Monthly requests"), { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText("Average input tokens"), { target: { value: "800" } });
    fireEvent.change(screen.getByLabelText("Average output tokens"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Task type"), { target: { value: "Chat" } });
    fireEvent.change(screen.getByLabelText("Quality requirement"), { target: { value: "Good enough is fine" } });
    fireEvent.change(screen.getByLabelText(/Repeated input prefix/), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText(/Batch-eligible requests/), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /calculate costs/i }));

    await vi.waitFor(() => expect(calculateCosts).toHaveBeenCalledOnce());
    expect(calculateCosts).toHaveBeenCalledWith([expect.objectContaining({
      provider: "OpenAI",
      model: "gpt-5.4-mini",
      monthlyRequests: 1000,
      inputTokens: 800,
      outputTokens: 300,
    })]);
  });
});
