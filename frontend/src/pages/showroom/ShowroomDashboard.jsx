import { useEffect, useState } from "react";
import { reportApi } from "../../api/endpoints";
import { localDateString } from "../../utils/date";

function StatCard({ label, value, isCurrency = true }) {
  return (
    <div className="dashboard-stat-card">
      <div className="dashboard-stat-label">{label}</div>
      <div className="dashboard-stat-value">
        {isCurrency ? `৳ ${Number(value).toLocaleString()}` : value}
      </div>
    </div>
  );
}

export default function ShowroomDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const today = localDateString();
    const [year, month] = today.split("-");
    reportApi
      .dashboard({ year, month })
      .then((res) => setData(res.data))
      .catch(() => setError("Could not load dashboard data."));
  }, []);

  if (error) return <div className="text-red-600 text-sm">{error}</div>;
  if (!data) return <div className="text-gray-500 text-sm">Loading dashboard...</div>;

  return (
    <div className="space-y-6">
      <header className="dashboard-heading">
        <div>
          <h1>Monthly overview</h1>
          <p className="dashboard-intro">Monthly statement for {data.period}</p>
        </div>
      </header>
      <section aria-labelledby="showroom-sales-title" className="space-y-3">
        <h2 id="showroom-sales-title">Sales and balance</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard label="Total Sale" value={data.total_sale} />
          <StatCard label="Cash Sale" value={data.cash_sale} />
          <StatCard label="Card Sale" value={data.card_sale} />
          <StatCard label="Expense" value={data.expense} />
          <StatCard label="Salary" value={data.salary} />
          <StatCard label="Deposit" value={data.deposit} />
          <StatCard label="Closing Balance" value={data.closing_balance} />
        </div>
      </section>
      <section aria-labelledby="showroom-stock-title" className="space-y-3">
        <h2 id="showroom-stock-title">Stock movement</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Stock Received" value={data.stock_summary.received} isCurrency={false} />
          <StatCard label="Stock Sold" value={data.stock_summary.sold} isCurrency={false} />
          <StatCard label="Customer Returns" value={data.stock_summary.returned} isCurrency={false} />
          <StatCard label="Returned to Factory" value={data.stock_summary.returned_to_factory} isCurrency={false} />
        </div>
      </section>
    </div>
  );
}
