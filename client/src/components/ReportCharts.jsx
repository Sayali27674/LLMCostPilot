import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function ReportCharts({ chartData, chartColors, spendingChart, formatCurrency }) {
  const savingsSummary = chartData.length
    ? chartData.map((item) => `${item.name}: ${formatCurrency(item.value)}`).join(", ")
    : "No supported strategy generated savings.";
  const spendingSummary = spendingChart
    .map((item) => `${item.name}: ${formatCurrency(item.monthly)}`)
    .join(", ");

  return (
    <section className="dashboard-grid" aria-label="Cost charts">
      <article className="dashboard-card chart-card">
        <h2>Savings breakdown</h2>
        {chartData.length > 0 ? (
          <div
            className="chart-accessible"
            role="img"
            aria-label={`Savings contributions. ${savingsSummary}`}
          >
            <div aria-hidden="true">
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
          </div>
        ) : <p className="empty-chart">No supported strategy generated savings.</p>}
        <p className="chart-note">Batch processing is excluded until verified batch pricing is available.</p>
      </article>
      <article className="dashboard-card chart-card">
        <h2>Current vs optimized</h2>
        <div
          className="chart-accessible"
          role="img"
          aria-label={`Monthly spending comparison. ${spendingSummary}`}
        >
          <div aria-hidden="true">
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
          </div>
        </div>
      </article>
    </section>
  );
}
