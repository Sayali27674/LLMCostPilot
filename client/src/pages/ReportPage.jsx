import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Copy, Printer, RotateCcw, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Navbar from "../components/Navbar";
import { fetchReport, submitLead } from "../services/api";
import { clearWorkloads } from "../utils/workloadStorage";

function getEmailStatusMessage(email = {}) {
  if (email.status === "accepted") {
    return "Resend accepted the email request. Delivery may take a little while; check the recipient inbox.";
  }
  if (email.status === "mocked") return "Your request was saved. Mock mode is enabled, so no email was sent.";
  if (email.status === "test_skipped") return "Your request was saved. Test mode intentionally skipped sending email.";
  if (email.status === "not_configured") {
    return email.reason === "missing_configuration"
      ? "Your request was saved, but the server is missing required email configuration."
      : "Your request was saved, but transactional email is not configured on the server.";
  }
  if (email.status === "invalid_sender") {
    return "Your request was saved, but the configured sender address has an invalid format.";
  }
  if (email.status === "unsupported_provider") {
    return "Your request was saved, but the configured email provider is unsupported.";
  }
  const failureMessages = {
    authentication_rejected: "Resend rejected the API credentials. Verify EMAIL_API_KEY.",
    sender_not_authorized: "Resend did not authorize the sender. Verify the sender domain in Resend.",
    invalid_request: "Resend rejected the email request. Check the sender and request configuration.",
    rate_limited: "Resend rate-limited the request. Try again later.",
    provider_unavailable: "Resend is temporarily unavailable. Try again later.",
    timeout: "The email provider request timed out. Check server connectivity and try again.",
    network_error: "The server could not connect to the email provider. Check server networking.",
    request_error: "The email provider request failed before acceptance.",
    provider_response_unconfirmed: "The email provider response did not confirm acceptance.",
  };
  return failureMessages[email.reason]
    || "Your request was saved, but the email provider did not confirm acceptance.";
}

export default function ReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [reportState, setReportState] = useState({ id: null, result: null, error: "" });
  const isLoading = reportState.id !== id;
  const result = isLoading ? null : reportState.result;
  const reportError = isLoading ? "" : reportState.error;
  const [copyMessage, setCopyMessage] = useState("");
  const [leadSkipped, setLeadSkipped] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [leadLoading, setLeadLoading] = useState(false);
  const [leadError, setLeadError] = useState("");
  const [leadMessage, setLeadMessage] = useState("");
  const [lead, setLead] = useState({
    email: "",
    company: "",
    jobRole: "",
    monthlySpendBand: "",
    privacyAcknowledged: false,
  });

  useEffect(() => {
    let active = true;
    fetchReport(id)
      .then((response) => {
        if (active) setReportState({ id, result: response.report, error: "" });
      })
      .catch((error) => {
        if (active) {
          setReportState({
            id,
            result: null,
            error: error.response?.status === 404
              ? "This shareable report could not be found."
              : error.response?.data?.message || "The report could not be loaded. Please try again.",
          });
        }
      })
    return () => {
      active = false;
    };
  }, [id]);

  if (isLoading) {
    return <><Navbar /><main className="simple-page"><div className="simple-card" role="status">Loading report…</div></main></>;
  }

  if (!result) {
    return (
      <>
        <Navbar />
        <main className="simple-page">
          <div className="simple-card" role="alert">
            <div className="eyebrow">COST REPORT</div>
            <h1>{reportError.includes("could not be found") ? "Report not found" : "Report unavailable"}</h1>
            <p>{reportError || "Calculate a cost analysis to view this report."}</p>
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
    try {
      await navigator.clipboard.writeText(summary);
      setCopyMessage("Summary copied.");
    } catch {
      setCopyMessage("Could not access the clipboard. Select and copy the summary manually.");
    }
  }

  async function copyReportLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyMessage("Shareable report link copied.");
    } catch {
      setCopyMessage("Could not access the clipboard. Copy the report URL from your address bar.");
    }
  }

  async function handleLeadSubmit(event) {
    event.preventDefault();
    setLeadError("");
    setLeadLoading(true);
    try {
      const response = await submitLead({ ...lead, publicId: result.publicId });
      setLeadSubmitted(true);
      setLeadMessage(getEmailStatusMessage(response.email));
    } catch (error) {
      setLeadError(error.response?.data?.message || "Your request could not be saved. Please try again.");
    } finally {
      setLeadLoading(false);
    }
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
            <button type="button" className="button secondary" onClick={copyReportLink}><Copy size={16} /> Copy report link</button>
            <button type="button" className="button secondary" onClick={copySummary}><Copy size={16} /> Copy summary</button>
            <button type="button" className="button secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
          </div>
        </header>
        {copyMessage && <p className="copy-feedback" role="status">{copyMessage}</p>}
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

        <section className="lead-capture dashboard-card">
          <h2>Want this report in your inbox?</h2>
          <p>We’ll email the shareable report link you requested. This is not a marketing subscription.</p>
          {leadSubmitted ? (
            <p className="success-banner" role="status">{leadMessage}</p>
          ) : leadSkipped ? (
            <p role="status">No email requested. You can still use and share this report.</p>
          ) : (
            <>
              {leadError && <p className="api-error" role="alert">{leadError}</p>}
              <form className="lead-form" onSubmit={handleLeadSubmit}>
                <label className="field">Email address
                  <input type="email" required maxLength="254" autoComplete="email" value={lead.email} onChange={(event) => setLead({ ...lead, email: event.target.value })} />
                </label>
                <label className="field">Company (optional)
                  <input type="text" maxLength="120" autoComplete="organization" value={lead.company} onChange={(event) => setLead({ ...lead, company: event.target.value })} />
                </label>
                <label className="field">Job role (optional)
                  <input type="text" maxLength="120" autoComplete="organization-title" value={lead.jobRole} onChange={(event) => setLead({ ...lead, jobRole: event.target.value })} />
                </label>
                <label className="field">Monthly LLM spend (optional)
                  <select value={lead.monthlySpendBand} onChange={(event) => setLead({ ...lead, monthlySpendBand: event.target.value })}>
                    <option value="">Select a band</option>
                    <option>Less than $100/month</option>
                    <option>$100–$500/month</option>
                    <option>$500–$1,000/month</option>
                    <option>$1,000–$5,000/month</option>
                    <option>More than $5,000/month</option>
                    <option>Not sure</option>
                  </select>
                </label>
                <label className="privacy-acknowledgement">
                  <input type="checkbox" required checked={lead.privacyAcknowledged} onChange={(event) => setLead({ ...lead, privacyAcknowledged: event.target.checked })} />
                  I understand my email is used to send this report link. This does not opt me into marketing.
                </label>
                <div className="lead-actions">
                  <button type="submit" className="button primary" disabled={leadLoading}>{leadLoading ? "Saving..." : "Email me the report"}</button>
                  <button type="button" className="button secondary" onClick={() => setLeadSkipped(true)}>Skip</button>
                </div>
              </form>
            </>
          )}
        </section>

        <footer className="report-footer">
          <button type="button" className="button secondary" onClick={() => navigate("/calculator")}><RotateCcw size={16} /> Recalculate costs</button>
          <button type="button" className="button secondary" onClick={startNewAnalysis}><Trash2 size={16} /> Start a new analysis</button>
        </footer>
      </main>
    </>
  );
}
