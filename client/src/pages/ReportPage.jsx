import { Link, useParams } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Copy, Printer, RotateCcw, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Navbar from "../components/Navbar";
import { loadCostResult } from "../utils/resultStorage";
import { clearWorkloads } from "../utils/workloadStorage";

export default function ReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const result = loadCostResult();
  const matches = result?.id === id;

  if (!matches) {
    return (
      <>
        <Navbar />
        <main className="simple-page">
          <div className="simple-card">
            <div className="eyebrow">COST REPORT</div>
            <h1>Report not available</h1>
            <p>Calculate a cost analysis to view this report.</p>
            <Link className="button primary" to="/calculator">Create a workload analysis</Link>
          </div>
        </main>
      </>
    );
  }

  const formatCurrency = (value) => typeof value === "number"
    ? `$${value.toFixed(2)}`
    : "Unavailable";

  const incomplete = result.workloadsWithUnavailablePricing?.length > 0
    || result.workloads?.some((workload) => workload.calculationStatus === "pricing-unavailable");
  const monthlySavings = result.totalMonthlySavings ?? 0;
  const businessMessage = incomplete
    ? "Some pricing is unavailable, so no savings threshold should be used for a purchase decision."
    : monthlySavings > 1000
      ? "Meterline can help capture additional savings through committed-use capacity and routing gateways."
      : monthlySavings < 50
        ? "Your setup appears relatively efficient; the identified savings are limited."
        : "The identified savings are meaningful, but remain estimates. Validate them against real workloads.";

  const chartData = [
    { name: "Model downgrade", value: result.breakdownByStrategy?.modelDowngrade || 0 },
    { name: "Prompt caching", value: result.breakdownByStrategy?.caching || 0 },
    { name: "Batch processing", value: result.breakdownByStrategy?.batch || 0 },
    { name: "Routing", value: result.breakdownByStrategy?.routing || 0 },
    { name: "Committed capacity", value: result.breakdownByStrategy?.committedCapacity || 0 },
  ].filter((item) => item.value > 0);
  const chartColors = ["#087f77", "#10233f", "#9aaeb5", "#6d8ee8", "#e0a73b"];

  const spendingChart = [
    { name: "Current", monthly: result.totalCurrentMonthlyCost || 0 },
    { name: "Optimized", monthly: result.totalOptimizedMonthlyCost || 0 },
  ];

  async function copySummary() {
    const summary = [
      `Current monthly cost: ${formatCurrency(result.totalCurrentMonthlyCost)}`,
      `Optimized monthly cost: ${formatCurrency(result.totalOptimizedMonthlyCost)}`,
      `Monthly savings: ${formatCurrency(result.totalMonthlySavings)}`,
      `Annual savings: ${formatCurrency(result.totalAnnualSavings)}`,
      `Savings percentage: ${(result.overallSavingsPercentage || 0).toFixed(2)}%`,
    ].join("\n");
    await navigator.clipboard?.writeText(summary);
  }

  function startNewAnalysis() {
    clearWorkloads();
    navigate("/calculator");
  }

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <header className="calculator-header">
          <div><div className="eyebrow">COST REPORT</div><h1>LLM cost analysis</h1><p>Deterministic estimates based on the entered workloads.</p></div>
          <div className="report-actions">
            <Link className="button secondary" to="/calculator"><ArrowLeft size={16} /> Edit workloads</Link>
            <button type="button" className="button secondary" onClick={copySummary}><Copy size={16} /> Copy summary</button>
            <button type="button" className="button secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
          </div>
        </header>
        <section className="headline-metrics" aria-label="Cost summary">
          <article><span>Current monthly spend</span><strong>{formatCurrency(result.totalCurrentMonthlyCost)}</strong></article>
          <article><span>Optimized monthly spend</span><strong>{formatCurrency(result.totalOptimizedMonthlyCost)}</strong></article>
          <article className="highlight"><span>Monthly savings</span><strong>{formatCurrency(result.totalMonthlySavings)}</strong></article>
          <article><span>Estimated annual savings</span><strong>{formatCurrency(result.totalAnnualSavings)}</strong></article>
          <article><span>Percentage savings</span><strong>{(result.overallSavingsPercentage || 0).toFixed(2)}%</strong></article>
        </section>

        <section className={`business-message ${incomplete ? "incomplete" : ""}`}>
          <strong>{incomplete ? "Incomplete pricing result" : monthlySavings > 1000 ? "Additional savings opportunity" : monthlySavings < 50 ? "Efficient setup" : "Savings opportunity"}</strong>
          <p>{businessMessage}</p>
          {!incomplete && monthlySavings > 1000 && <button type="button" className="button primary">Discuss committed-use capacity</button>}
          {!incomplete && monthlySavings < 50 && <button type="button" className="button secondary">Set a price-drop alert</button>}
        </section>

        <section className="dashboard-grid">
          <article className="dashboard-card chart-card">
            <h2>Savings breakdown</h2>
            {chartData.length > 0 ? (
              <div className="chart-accessible" role="img" aria-label="Savings contribution chart">
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={2}>
                      {chartData.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value) => formatCurrency(value)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="empty-chart">No supported strategy generated savings.</p>}
            <p className="chart-note">Batch processing is excluded until verified batch pricing is available.</p>
          </article>
          <article className="dashboard-card chart-card">
            <h2>Current vs optimized</h2>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={spendingChart} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis tickFormatter={(value) => `$${value}`} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
                <Bar dataKey="monthly" name="Monthly cost (USD)" fill="#087f77" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </article>
        </section>

        <section className="dashboard-section">
          <div className="section-title"><h2>Workload breakdown</h2><span>{result.totalWorkloadCount || result.workloads?.length || 0} workloads</span></div>
          {result.workloads?.map((workload) => (
            <article className="workload-result" key={workload.workloadId}>
              <div className="workload-result-heading">
                <div><span className="eyebrow">WORKLOAD</span><h3>{workload.currentProvider} / {workload.currentModel}</h3></div>
                <strong>{formatCurrency(workload.finalOptimizedMonthlyCost)} / month</strong>
              </div>
              {workload.calculationStatus === "pricing-unavailable" ? (
                <p className="unavailable-note">Public per-token pricing is unavailable. This workload is excluded from priced totals.</p>
              ) : (
                <div className="workload-details">
                  <dl><dt>Requests</dt><dd>{workload.monthlyRequests?.toLocaleString()}</dd></dl>
                  <dl><dt>Input tokens</dt><dd>{workload.monthlyInputTokens?.toLocaleString()}</dd></dl>
                  <dl><dt>Output tokens</dt><dd>{workload.monthlyOutputTokens?.toLocaleString()}</dd></dl>
                  <dl><dt>Input cost</dt><dd>{formatCurrency(workload.currentInputCost)}</dd></dl>
                  <dl><dt>Output cost</dt><dd>{formatCurrency(workload.currentOutputCost)}</dd></dl>
                  <dl><dt>Current cost</dt><dd>{formatCurrency(workload.currentTotalCost)}</dd></dl>
                  <dl><dt>Monthly savings</dt><dd>{formatCurrency(workload.monthlySavings)}</dd></dl>
                  <dl><dt>Annual savings</dt><dd>{formatCurrency(workload.annualSavings)}</dd></dl>
                </div>
              )}
              <div className="recommendation">
                <strong>Recommendation</strong>
                <p>{workload.recommendedReason || "No recommendation was available."}</p>
                {workload.recommendedTradeoffs?.map((tradeoff) => <small key={tradeoff}>{tradeoff}</small>)}
              </div>

              {workload.topThreeAlternatives?.length > 0 && (
                <div className="model-comparison">
                  <h3>Top eligible model options</h3>
                  <div className="model-cards">
                    {workload.topThreeAlternatives.map((model) => (
                      <article key={model.modelId}>
                        <div><strong>{model.displayName}</strong><span>{model.provider}</span></div>
                        <dl><dt>Tier</dt><dd>{model.modelTier} / {model.qualityTier}</dd></dl>
                        <dl><dt>Monthly cost</dt><dd>{formatCurrency(model.monthlyCost)}</dd></dl>
                        <dl><dt>Potential savings</dt><dd>{formatCurrency(model.monthlySavings)}</dd></dl>
                        <p>{model.advantages?.join(" ")}</p>
                        <small>{model.limitations?.join(" ")}</small>
                      </article>
                    ))}
                  </div>
                </div>
              )}
              {workload.optimizationStrategies && (
                <details className="strategy-details">
                  <summary>Optimization strategy details</summary>
                  {Object.entries(workload.optimizationStrategies).map(([name, strategy]) => (
                    <div key={name}>
                      <strong>{name}</strong>
                      <span>{strategy.status}</span>
                      <p>{strategy.reason || strategy.caveat || "No additional detail."}</p>
                    </div>
                  ))}
                </details>
              )}
            </article>
          ))}
        </section>

        {result.warnings?.length > 0 && <section className="dashboard-card warning-card"><h2>Warnings and limitations</h2>{result.warnings.map((warning) => <p key={warning}>{warning}</p>)}</section>}
        {result.assumptions?.length > 0 && <section className="dashboard-card warning-card"><h2>Calculation assumptions</h2>{result.assumptions.map((assumption) => <p key={assumption}>{assumption}</p>)}</section>}

        <footer className="report-footer">
          <button type="button" className="button secondary" onClick={() => navigate("/calculator")}><RotateCcw size={16} /> Recalculate costs</button>
          <button type="button" className="button secondary" onClick={startNewAnalysis}><Trash2 size={16} /> Start a new analysis</button>
        </footer>
      </main>
    </>
  );
}
