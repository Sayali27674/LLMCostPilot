import { Link, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";

export default function ReportPage() {
  const { id } = useParams();
  return (
    <>
      <Navbar />
      <main className="simple-page">
        <div className="simple-card">
          <div className="eyebrow">PUBLIC REPORT</div>
          <h1>Report generation is coming soon</h1>
          <p>Report <strong>{id}</strong> has not been generated in this phase.</p>
          <Link className="button primary" to="/calculator">Create a workload analysis</Link>
        </div>
      </main>
    </>
  );
}
