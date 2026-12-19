import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles/app.css";

const LandingPage = lazy(() => import("./pages/LandingPage.jsx"));
const CalculatorPage = lazy(() => import("./pages/CalculatorPage.jsx"));
const ReportPage = lazy(() => import("./pages/ReportPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<main className="simple-page"><div className="simple-card" role="status">Loading Meterline…</div></main>}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/calculator" element={<CalculatorPage />} />
          <Route path="/report/:id" element={<ReportPage />} />
          <Route path="/app/report/:id" element={<ReportPage />} />
          <Route path="/not-found" element={<NotFoundPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
