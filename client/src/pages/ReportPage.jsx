import { Link, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { loadCostResult } from "../utils/resultStorage";

export default function ReportPage() {
  const { id } = useParams();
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

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <header className="calculator-header">
          <div><div className="eyebrow">COST REPORT</div><h1>Preliminary savings report</h1><p>Deterministic estimates based on the entered workloads.</p></div>
          <Link className="text-button" to="/calculator">Edit workloads</Link>
        </header>
        <section className="estimate-results">
          <div className="estimate-summary">
            <div><span>Current monthly cost</span><strong>{formatCurrency(result.totalCurrentMonthlyCost)}</strong></div>
            <div><span>Optimized monthly cost</span><strong>{formatCurrency(result.totalOptimizedMonthlyCost)}</strong></div>
            <div><span>Potential monthly savings</span><strong>{formatCurrency(result.totalMonthlySavings)}</strong></div>
          </div>
          {result.workloads?.map((workload) => (
            <div className="estimate-workload" key={workload.workloadId}>
              <div>
                <strong>{workload.currentProvider} / {workload.currentModel}</strong>
                {workload.calculationStatus === "pricing-unavailable"
                  ? <p>Public per-token pricing is unavailable.</p>
                  : <p>Current: {formatCurrency(workload.currentTotalCost)} / month</p>}
              </div>
              <div>
                <strong>Optimized: {formatCurrency(workload.finalOptimizedMonthlyCost)} / month</strong>
                <p>Savings: {workload.savingsPercentage.toFixed(2)}%</p>
              </div>
            </div>
          ))}
          {result.warnings?.length > 0 && <p className="estimate-assumption">{result.warnings.join(" ")}</p>}
          {result.assumptions?.length > 0 && <p className="estimate-assumption">{result.assumptions.join(" ")}</p>}
        </section>
      </main>
    </>
  );
}
