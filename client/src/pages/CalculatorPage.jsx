import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, RotateCcw, CheckCircle2, AlertCircle, LoaderCircle } from "lucide-react";
import Navbar from "../components/Navbar";
import { clearWorkloads, loadWorkloads, saveWorkloads } from "../utils/workloadStorage";
import { fetchModelCatalogue, validateWorkloads } from "../services/api";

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
  const [providers, setProviders] = useState([]);
  const [models, setModels] = useState([]);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [catalogueError, setCatalogueError] = useState("");

  useEffect(() => saveWorkloads(workloads), [workloads]);

  const loadCatalogue = useCallback(() => fetchModelCatalogue()
    .then((catalogue) => {
      setProviders(catalogue.providers);
      setModels(catalogue.models);
      setWorkloads((current) => current.map((item) => {
        const matchingModel = catalogue.models.find((model) =>
          model.provider === item.provider
          && (model.modelId === item.model || model.displayName === item.model),
        );
        return matchingModel ? { ...item, model: matchingModel.modelId } : item;
      }));
    })
    .catch(() => {
      setCatalogueError("The model catalogue could not be loaded. Check that the API is running, then retry.");
    })
    .finally(() => {
      setIsLoadingModels(false);
    }), []);

  useEffect(() => {
    loadCatalogue();
  }, [loadCatalogue]);

  function retryCatalogue() {
    setCatalogueError("");
    setIsLoadingModels(true);
    loadCatalogue();
  }

  function updateWorkload(id, field, value) {
    setWorkloads((current) => current.map((item) => item.id === id ? { ...item, [field]: value, ...(field === "provider" ? { model: "" } : {}) } : item));
    setErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors[`${id}-${field}`];
      if (field === "provider") delete nextErrors[`${id}-model`];
      return nextErrors;
    });
    setSubmitted(false);
    setApiError("");
  }

  function addWorkload() {
    setWorkloads((current) => [...current, createWorkload()]);
    setErrors({});
    setSubmitted(false);
  }

  function removeWorkload(id) {
    setWorkloads((current) => current.length === 1 ? [createWorkload()] : current.filter((item) => item.id !== id));
    setErrors({});
    setSubmitted(false);
  }

  function resetForm() {
    clearWorkloads();
    setWorkloads([createWorkload()]);
    setErrors({});
    setSubmitted(false);
    setApiError("");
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
    setSubmitted(false);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError("");
    if (!validate()) return;

    const payload = workloads.map((item) => ({
      provider: item.provider,
      model: item.model,
      monthlyRequests: Number(item.monthlyRequests),
      inputTokens: Number(item.inputTokens),
      outputTokens: Number(item.outputTokens),
      taskType: item.taskType,
      quality: item.quality,
      repeatedPrefixPercentage: Number(item.repeatedPrefixPercentage),
      batchPercentage: Number(item.batchPercentage),
    }));

    setIsSubmitting(true);
    try {
      await validateWorkloads(payload);
      setSubmitted(true);
      requestAnimationFrame(() => {
        document.querySelector(".success-banner")?.scrollIntoView({ behavior: "smooth" });
      });
    } catch (error) {
      const response = error.response?.data;
      if (response?.errors) {
        const serverErrors = {};
        response.errors.forEach((itemError) => {
          const match = itemError.field.match(/^workloads\.(\d+)\.(.+)$/);
          if (match && workloads[Number(match[1])]) {
            serverErrors[`${workloads[Number(match[1])].id}-${match[2]}`] = itemError.message;
          } else {
            setApiError(itemError.message);
          }
        });
        setErrors(serverErrors);
      } else {
        setApiError(response?.message || "Could not reach the API. Your workloads remain saved in this browser.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const modelsForProvider = (provider) => models.filter((model) => model.provider === provider);

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <header className="calculator-header">
          <div><div className="eyebrow">WORKLOAD ANALYSIS</div><h1>Enter your LLM workloads</h1><p>Add one line for each distinct model and usage pattern.</p></div>
          <button className="text-button" type="button" onClick={resetForm}><RotateCcw size={16} /> Reset form</button>
        </header>
        {catalogueError && <div className="api-error" role="alert"><AlertCircle size={18} /><span>{catalogueError}</span><button type="button" onClick={retryCatalogue}>Retry</button></div>}
        {apiError && <div className="api-error" role="alert"><AlertCircle size={18} /><span>{apiError}</span></div>}
        {submitted && <div className="success-banner"><CheckCircle2 size={18} /> Workloads passed backend validation and remain saved locally.</div>}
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
                    {providers.map((provider) => <option key={provider}>{provider}</option>)}
                  </select>
                </Field>
                <Field label="Current model" error={errors[`${item.id}-model`]}>
                  <select value={item.model} onChange={(event) => updateWorkload(item.id, "model", event.target.value)}>
                    <option value="">Select model</option>
                    {modelsForProvider(item.provider).map((model) => <option key={model.modelId} value={model.modelId}>{model.displayName}{model.inputPricePerMillion === null ? " (pricing unavailable)" : ""}</option>)}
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
            <button className="button primary" type="submit" disabled={isSubmitting || isLoadingModels || Boolean(catalogueError)}>
              {isSubmitting ? <><LoaderCircle className="spinner" size={18} /> Validating...</> : "Validate workloads"}
            </button>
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
        {suffix && <span className="suffix" aria-hidden="true">{suffix}</span>}
      </div>
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}
