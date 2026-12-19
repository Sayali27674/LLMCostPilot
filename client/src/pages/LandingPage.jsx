import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Database, Gauge, ShieldCheck } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">LLM COST INTELLIGENCE</div>
            <h1>Stop Overpaying for <span>AI APIs.</span></h1>
            <p>Analyze your LLM workloads, discover cheaper models, and uncover opportunities to reduce your monthly AI spending.</p>
            <div className="hero-actions">
              <Link className="button primary" to="/calculator">Analyze My LLM Costs <ArrowRight size={18} /></Link>
              <a className="button secondary" href="#how-it-works">How It Works</a>
            </div>
          </div>
          <div className="hero-panel" aria-label="Example cost overview">
            <div className="panel-heading"><span>Example monthly LLM spend</span><span className="status-dot">Illustrative</span></div>
            <div className="metric">$18,420</div>
            <div className="saving-row"><span>Potential savings</span><strong>$6,810 / month</strong></div>
            <div className="chart-bars">
              {[74, 58, 82, 46, 68, 39, 52].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}
            </div>
            <div className="panel-footer"><span>Current</span><strong>Optimized</strong></div>
          </div>
        </section>

        <section className="problem section">
          <div className="section-heading">
            <div className="eyebrow">THE COST CHALLENGE</div>
            <h2>Most teams use frontier models for simple workloads.</h2>
          </div>
          <div className="problem-grid">
            <article><Database /><h3>Spend without visibility</h3><p>API usage is spread across providers, projects, and teams.</p></article>
            <article><Gauge /><h3>Pay for unnecessary capability</h3><p>Routine tasks often use more expensive models than they need.</p></article>
            <article><BarChart3 /><h3>Miss every optimization</h3><p>Caching, batching, routing, and discounts remain unexplored.</p></article>
          </div>
        </section>

        <section className="section" id="how-it-works">
          <div className="section-heading centered">
            <div className="eyebrow">HOW IT WORKS</div>
            <h2>From workload to clear savings opportunities</h2>
          </div>
          <div className="steps">
            <article><span>01</span><h3>Describe workloads</h3><p>Add your providers, models, token usage, and request volumes.</p></article>
            <article><span>02</span><h3>Review recommendations</h3><p>Compare safer and lower-cost model choices for each task.</p></article>
            <article><span>03</span><h3>Estimate savings</h3><p>See monthly and annual opportunities before changing infrastructure.</p></article>
          </div>
        </section>

        <section className="section benefits">
          <div className="section-heading"><div className="eyebrow">BUILT FOR CLARITY</div><h2>Make cost decisions with evidence.</h2></div>
          <div className="benefit-grid">
            <div><ShieldCheck /><h3>Honest and explainable</h3><p>Understand which assumptions and optimizations affect each estimate.</p></div>
            <div><Gauge /><h3>Fast workload analysis</h3><p>Build one or many workload lines in a simple, focused interface.</p></div>
          </div>
        </section>

        <section className="section providers">
          <p>Designed for workloads across leading providers</p>
          <div><strong>OpenAI</strong><strong>Anthropic</strong><strong>Google Gemini</strong><strong>Mistral</strong><strong>DeepSeek</strong><strong>Groq</strong></div>
        </section>

        <section className="final-cta">
          <h2>Find out what your AI stack could save.</h2>
          <Link className="button primary" to="/calculator">Start your analysis <ArrowRight size={18} /></Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
