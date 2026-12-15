import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <div className="brand footer-brand"><span className="brand-mark">M</span><span>METERLINE</span></div>
          <p>Make every AI API dollar accountable.</p>
        </div>
        <div className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/calculator">Cost calculator</Link>
        </div>
      </div>
      <div className="footer-bottom">© 2026 Meterline. Independent cost analysis tool.</div>
    </footer>
  );
}
