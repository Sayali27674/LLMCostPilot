import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import CalculatorPage from "./CalculatorPage";

describe("CalculatorPage", () => {
  beforeEach(() => localStorage.clear());

  it("adds and removes workload lines", () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    fireEvent.click(screen.getByRole("button", { name: /add workload/i }));
    expect(screen.getByText("Workload 2")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /remove/i })[1]);
    expect(screen.queryByText("Workload 2")).not.toBeInTheDocument();
  });

  it("shows required field validation", () => {
    render(<BrowserRouter><CalculatorPage /></BrowserRouter>);
    fireEvent.click(screen.getByRole("button", { name: /validate workloads/i }));
    expect(screen.getAllByText("This field is required.").length).toBeGreaterThan(0);
  });
});
