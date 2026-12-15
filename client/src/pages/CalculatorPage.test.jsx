import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalculatorPage from "./CalculatorPage";

vi.mock("../services/api", () => ({
  fetchModelCatalogue: vi.fn(),
  validateWorkloads: vi.fn(),
}));

import { fetchModelCatalogue, validateWorkloads } from "../services/api";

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
    fireEvent.click(screen.getByRole("button", { name: /validate workloads/i }));
    expect(screen.getAllByText("This field is required.").length).toBeGreaterThan(0);
  });

  it("loads providers and models from the backend catalogue", async () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    await screen.findByRole("option", { name: "OpenAI" });
    fireEvent.change(screen.getByLabelText("Current provider"), { target: { value: "OpenAI" } });
    expect(await screen.findByRole("option", { name: "GPT-5.4 mini" })).toBeInTheDocument();
    expect(fetchModelCatalogue).toHaveBeenCalledOnce();
  });

  it("submits valid workloads to backend validation", async () => {
    validateWorkloads.mockResolvedValue({ success: true });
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
    fireEvent.click(screen.getByRole("button", { name: /validate workloads/i }));

    expect(await screen.findByText(/passed backend validation/i)).toBeInTheDocument();
    expect(validateWorkloads).toHaveBeenCalledWith([expect.objectContaining({
      provider: "OpenAI",
      model: "gpt-5.4-mini",
      monthlyRequests: 1000,
      inputTokens: 800,
      outputTokens: 300,
    })]);
  });
});
