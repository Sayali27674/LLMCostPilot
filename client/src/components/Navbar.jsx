import { Link, NavLink } from "react-router-dom";

export default function Navbar() {
  return (
    <nav className="navbar" aria-label="Primary">
      <Link className="brand" to="/" aria-label="Meterline home">
        <span className="brand-mark">M</span>
        <span>METERLINE</span>
      </Link>
      <div className="nav-links">
        <NavLink to="/">Home</NavLink>
        <a href="/#how-it-works">How it works</a>
        <NavLink className="nav-cta" to="/calculator">Analyze costs</NavLink>
      </div>
    </nav>
  );
}
