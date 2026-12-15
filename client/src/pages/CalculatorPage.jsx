import { useEffect, useState } from "react";
import { Plus, Trash2, RotateCcw, CheckCircle2 } from "lucide-react";
import Navbar from "../components/Navbar";
import { PROVIDERS, MODELS_BY_PROVIDER } from "../config/models";
import { clearWorkloads, loadWorkloads, saveWorkloads } from "../utils/workloadStorage";

const TASK_TYPES = ["Chat", "Classification / Extraction", "Summarization", "Code Generation", "RAG / Q&A", "Agentic / Multi-step"];
const QUALITY_OPTIONS = ["Must stay frontier", "Good enough is fine", "Cheapest that works"];

function createWorkload() {
  return {
    id: crypto.randomUUID(),
    provider: "",
    model: "",
    monthlyRequests: "",
    inputTokens: "",
    outputTokens: "",
    taskType: "",
    quality: "",
    repeatedPrefixPercentage: "",
    batchPercentage: "",
  };
}

export default function CalculatorPage() {
  const [workloads, setWorkloads] = useState(() => loadWorkloads([createWorkload()]));
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => saveWorkloads(workloads), [workloads]);

  function updateWorkload(id, field, value) {
    setWorkloads((current) => current.map((item) => item.id === id ? { ...item, [field]: value, ...(field === "provider" ? { model: "" } : {}) } : item));
  }

  function addWorkload() {
    setWorkloads((current) => [...current, createWorkload()]);
  }

  function removeWorkload(id) {
    setWorkloads((current) => current.length === 1 ? [createWorkload()] : current.filter((item) => item.id !== id));
  }

  function resetForm() {
    clearWorkloads();
    setWorkloads([createWorkload()]);
    setErrors({});
    setSubmitted(false);
  }

  function validate() {
    const nextErrors = {};
    workloads.forEach((item) => {
      ["provider", "model", "taskType", "quality"].forEach((field) => {
        if (!item[field]) nextErrors[`${item.id}-${field}`] = "This field is required.";
      });
      ["monthlyRequests", "inputTokens", "outputTokens", "repeatedPrefixPercentage", "batchPercentage"].forEach((field) => {
        const value = Number(item[field]);
        if (item[field] === "" || !Number.isFinite(value) || value < 0) {
          nextErrors[`${item.id}-${field}`] = "Enter a number of 0 or more.";
        }
      });
      ["monthlyRequests", "inputTokens", "outputTokens"].forEach((field) => {
        if (item[field] !== "" && Number(item[field]) <= 0) {
          nextErrors[`${item.id}-${field}`] = "Enter a positive number.";
        }
      });
      ["repeatedPrefixPercentage", "batchPercentage"].forEach((field) => {
        if (item[field] !== "" && Number(item[field]) > 100) {
          nextErrors[`${item.id}-${field}`] = "Enter a percentage from 0 to 100.";
        }
      });
    });
    setErrors(nextErrors);
    setSubmitted(Object.keys(nextErrors).length === 0);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (validate()) {
      document.querySelector(".success-banner")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <header className="calculator-header">
          <div><div className="eyebrow">WORKLOAD ANALYSIS</div><h1>Enter your LLM workloads</h1><p>Add one line for each distinct model and usage pattern.</p></div>
          <button className="text-button" type="button" onClick={resetForm}><RotateCcw size={16} /> Reset form</button>
        </header>
        {submitted && <div className="success-banner"><CheckCircle2 size={18} /> All workload lines are valid and saved locally.</div>}
        <form onSubmit={handleSubmit} noValidate>
          {workloads.map((item, index) => (
            <section className="workload-card" key={item.id}>
              <div className="card-heading">
                <h2>Workload {index + 1}</h2>
                <button className="remove-button" type="button" onClick={() => removeWorkload(item.id)}><Trash2 size={16} /> Remove</button>
              </div>
              <div className="form-grid">
                <Field label="Current provider" error={errors[`${item.id}-provider`]}>
                  <select value={item.provider} onChange={(event) => updateWorkload(item.id, "provider", event.target.value)}>
                    <option value="">Select provider</option>
                    {PROVIDERS.map((provider) => <option key={provider}>{provider}</option>)}
                  </select>
                </Field>
                <Field label="Current model" error={errors[`${item.id}-model`]}>
                  <select value={item.model} onChange={(event) => updateWorkload(item.id, "model", event.target.value)}>
                    <option value="">Select model</option>
                    {(MODELS_BY_PROVIDER[item.provider] || []).map((model) => <option key={model}>{model}</option>)}
                  </select>
                </Field>
                <Field label="Monthly requests" error={errors[`${item.id}-monthlyRequests`]}>
                  <input type="number" min="1" value={item.monthlyRequests} onChange={(event) => updateWorkload(item.id, "monthlyRequests", event.target.value)} placeholder="100000" />
                </Field>
                <Field label="Average input tokens" error={errors[`${item.id}-inputTokens`]}>
                  <input type="number" min="1" value={item.inputTokens} onChange={(event) => updateWorkload(item.id, "inputTokens", event.target.value)} placeholder="800" />
                </Field>
                <Field label="Average output tokens" error={errors[`${item.id}-outputTokens`]}>
                  <input type="number" min="1" value={item.outputTokens} onChange={(event) => updateWorkload(item.id, "outputTokens", event.target.value)} placeholder="300" />
                </Field>
                <Field label="Task type" error={errors[`${item.id}-taskType`]}>
                  <select value={item.taskType} onChange={(event) => updateWorkload(item.id, "taskType", event.target.value)}>
                    <option value="">Select task</option>
                    {TASK_TYPES.map((task) => <option key={task}>{task}</option>)}
                  </select>
                </Field>
                <Field label="Quality requirement" error={errors[`${item.id}-quality`]}>
                  <select value={item.quality} onChange={(event) => updateWorkload(item.id, "quality", event.target.value)}>
                    <option value="">Select requirement</option>
                    {QUALITY_OPTIONS.map((quality) => <option key={quality}>{quality}</option>)}
                  </select>
                </Field>
                <Field label="Repeated input prefix" error={errors[`${item.id}-repeatedPrefixPercentage`]} suffix="%">
                  <input type="number" min="0" max="100" value={item.repeatedPrefixPercentage} onChange={(event) => updateWorkload(item.id, "repeatedPrefixPercentage", event.target.value)} placeholder="25" />
                </Field>
                <Field label="Batch-eligible requests" error={errors[`${item.id}-batchPercentage`]} suffix="%">
                  <input type="number" min="0" max="100" value={item.batchPercentage} onChange={(event) => updateWorkload(item.id, "batchPercentage", event.target.value)} placeholder="20" />
                </Field>
              </div>
            </section>
          ))}
          <div className="form-actions">
            <button className="button secondary" type="button" onClick={addWorkload}><Plus size={18} /> Add workload</button>
            <button className="button primary" type="submit">Validate workloads</button>
          </div>
        </form>
      </main>
    </>
  );
}

function Field({ label, error, suffix, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={suffix ? "input-with-suffix" : ""}>
        {children}
        {suffix && <span className="suffix">{suffix}</span>}
      </div>
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}
