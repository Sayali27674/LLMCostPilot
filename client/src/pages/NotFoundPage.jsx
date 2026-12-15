import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="simple-page">
      <div className="simple-card">
        <div className="eyebrow">404</div>
        <h1>Page not found</h1>
        <p>The page you requested does not exist.</p>
        <Link className="button primary" to="/">Return home</Link>
      </div>
    </main>
  );
}
