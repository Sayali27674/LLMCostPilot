import { cloneElement, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, RotateCcw, CheckCircle2, AlertCircle, LoaderCircle } from "lucide-react";
import Navbar from "../components/Navbar";
import { clearWorkloads, loadWorkloads, saveWorkloads } from "../utils/workloadStorage";
import { fetchModelCatalogue, parseWorkloadDescription, saveReport } from "../services/api";
import { saveCostResult } from "../utils/resultStorage";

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
  const navigate = useNavigate();
  const [workloads, setWorkloads] = useState(() => loadWorkloads([createWorkload()]));
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [providers, setProviders] = useState([]);
  const [models, setModels] = useState([]);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [catalogueError, setCatalogueError] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [intakeDescription, setIntakeDescription] = useState("");
  const [intakeMode, setIntakeMode] = useState("intake");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [intakeError, setIntakeError] = useState("");
  const [intakeDiagnostic, setIntakeDiagnostic] = useState(null);
  const [workloadsConfirmed, setWorkloadsConfirmed] = useState(false);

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
    setWorkloads((current) => current.map((item) => item.id === id ? {
      ...item,
      [field]: value,
      fieldSources: { ...item.fieldSources, [field]: "user-provided" },
      ...(field === "provider" ? { model: "", fieldSources: { ...item.fieldSources, model: "missing" } } : {}),
    } : item));
    setErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors[`${id}-${field}`];
      if (field === "provider") delete nextErrors[`${id}-model`];
      return nextErrors;
    });
    setSubmitted(false);
    setApiError("");
    setEstimate(null);
    setWorkloadsConfirmed(false);
  }

  async function analyzeDescription() {
    setIntakeError("");
    setIntakeDiagnostic(null);
    setIsAnalyzing(true);
    setWorkloadsConfirmed(false);
    try {
      const response = await parseWorkloadDescription(intakeDescription);
      setWorkloads(response.workloads.map((workload) => ({
        ...workload,
        id: workload.id || crypto.randomUUID(),
      })));
      setIntakeMode("review");
    } catch (error) {
      setIntakeDiagnostic(error.response?.data?.providerDiagnostic || null);
      setIntakeError(error.response?.data?.message
        || "AI intake is unavailable. Your description is preserved and manual entry remains available.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function openManualEntry() {
    setIntakeMode("manual");
    setIntakeError("");
  }

  function addWorkload() {
    setWorkloads((current) => [...current, createWorkload()]);
    setErrors({});
    setSubmitted(false);
    setEstimate(null);
    setWorkloadsConfirmed(false);
  }

  function removeWorkload(id) {
    setWorkloads((current) => current.length === 1 ? [createWorkload()] : current.filter((item) => item.id !== id));
    setErrors({});
    setSubmitted(false);
    setEstimate(null);
    setWorkloadsConfirmed(false);
  }

  function resetForm() {
    clearWorkloads();
    setWorkloads([createWorkload()]);
    setErrors({});
    setSubmitted(false);
    setApiError("");
    setEstimate(null);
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
    setEstimate(null);
    if (intakeMode === "review" && !workloadsConfirmed) {
      setApiError("Review the extracted workloads and confirm they are correct before calculating costs.");
      return;
    }
    if (!validate()) return;

    const payload = workloads.map((item) => ({
      id: item.id,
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
      const response = await saveReport(payload);
      saveCostResult({ id: response.report.publicId, ...response.report });
      navigate(`/report/${response.report.publicId}`);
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
        {intakeMode !== "manual" && (
          <section className="intake-panel">
            <div className="intake-heading">
              <div>
                <div className="eyebrow">AI WORKLOAD INTAKE</div>
                <h2>Describe your workloads in plain English</h2>
                <p>Meterline extracts the fields for review. It does not calculate prices or savings.</p>
              </div>
              {intakeMode === "review" && <button type="button" className="text-button" onClick={() => setIntakeMode("intake")}>Edit description</button>}
            </div>
            {intakeMode === "intake" && (
              <>
                <label className="field" htmlFor="workload-description">
                  <span>Workload description</span>
                  <textarea
                    id="workload-description"
                    maxLength={4000}
                    value={intakeDescription}
                    onChange={(event) => setIntakeDescription(event.target.value)}
                    placeholder="Example: We run a customer support chatbot with OpenAI GPT-5.4. It handles 40,000 conversations per month, with 2,000 input tokens and 500 output tokens per request."
                  />
                </label>
                <div className="intake-footer">
                  <span>{intakeDescription.length}/4000 characters</span>
                  <button type="button" className="button secondary" onClick={openManualEntry}>Enter manually instead</button>
                  <button type="button" className="button primary" disabled={isAnalyzing || intakeDescription.trim().length < 20} onClick={analyzeDescription}>
                    {isAnalyzing ? <><LoaderCircle className="spinner" size={18} /> Analyzing...</> : "Analyze workload"}
                  </button>
                </div>
                {intakeError && <div className="api-error" role="alert"><AlertCircle size={18} /><div><span>{intakeError}</span>{intakeDiagnostic?.httpStatus && <small className="provider-diagnostic">Provider response: HTTP {intakeDiagnostic.httpStatus}{intakeDiagnostic.errorCode ? ` (${intakeDiagnostic.errorCode})` : ""}{intakeDiagnostic.errorType ? ` — ${intakeDiagnostic.errorType}` : ""}{intakeDiagnostic.retryAfterSeconds ? ` — retry after ${intakeDiagnostic.retryAfterSeconds}s` : ""}{intakeDiagnostic.requestId ? ` — request ${intakeDiagnostic.requestId}` : ""}</small>}</div><button type="button" onClick={openManualEntry}>Use manual entry</button></div>}
              </>
            )}
            {intakeMode === "review" && (
              <div className="review-confirmation">
                <CheckCircle2 size={18} />
                <label>
                  <input type="checkbox" checked={workloadsConfirmed} onChange={(event) => setWorkloadsConfirmed(event.target.checked)} />
                  I reviewed the extracted values and confirm they are correct.
                </label>
              </div>
            )}
          </section>
        )}
        {submitted && <div className="success-banner"><CheckCircle2 size={18} /> Cost estimates generated and workloads remain saved locally.</div>}
        {estimate && (
          <section className="estimate-results" aria-live="polite">
            <div className="estimate-summary">
              <div><span>Estimated monthly cost</span><strong>${estimate.monthlyCost.toFixed(2)}</strong></div>
              <div><span>Estimated annual cost</span><strong>${estimate.annualCost.toFixed(2)}</strong></div>
              <div><span>Potential monthly savings</span><strong>${estimate.monthlySavings.toFixed(2)}</strong></div>
            </div>
            {estimate.workloads.map((item, index) => (
              <div className="estimate-workload" key={`${item.provider}-${item.model}-${index}`}>
                <div>
                  <strong>{item.current?.displayName || item.model}</strong>
                  {item.pricingUnavailable
                    ? <p>Public per-token pricing is unavailable for this model.</p>
                    : <p>Current estimate: ${item.current.monthlyCost.toFixed(2)} / month</p>}
                </div>
                {item.cheapest && (
                  <div>
                    <strong>Lowest estimated: {item.cheapest.displayName}</strong>
                    <p>{item.cheapest.provider} - ${item.cheapest.monthlyCost.toFixed(2)} / month</p>
                  </div>
                )}
              </div>
            ))}
            <p className="estimate-assumption">{estimate.assumptions.join(" ")}</p>
          </section>
        )}
        <form onSubmit={handleSubmit} noValidate>
          {workloads.map((item, index) => (
            <section className="workload-card" key={item.id}>
              <div className="card-heading">
                <h2>Workload {index + 1}</h2>
                <button className="remove-button" type="button" onClick={() => removeWorkload(item.id)}><Trash2 size={16} /> Remove</button>
              </div>
              <div className="form-grid">
                <Field id={item.id} label="Current provider" source={item.fieldSources?.provider} error={errors[`${item.id}-provider`]}>
                  <select aria-label="Current provider" value={item.provider} onChange={(event) => updateWorkload(item.id, "provider", event.target.value)}>
                    <option value="">Select provider</option>
                    {providers.map((provider) => <option key={provider}>{provider}</option>)}
                  </select>
                </Field>
                <Field id={item.id} label="Current model" source={item.fieldSources?.model} error={errors[`${item.id}-model`]}>
                  <select aria-label="Current model" value={item.model} onChange={(event) => updateWorkload(item.id, "model", event.target.value)}>
                    <option value="">Select model</option>
                    {modelsForProvider(item.provider).map((model) => <option key={model.modelId} value={model.modelId}>{model.displayName}{model.inputPricePerMillion === null ? " (pricing unavailable)" : ""}</option>)}
                  </select>
                </Field>
                <Field id={item.id} label="Monthly requests" source={item.fieldSources?.monthlyRequests} error={errors[`${item.id}-monthlyRequests`]}>
                  <input aria-label="Monthly requests" type="number" min="1" value={item.monthlyRequests} onChange={(event) => updateWorkload(item.id, "monthlyRequests", event.target.value)} placeholder="100000" />
                </Field>
                <Field id={item.id} label="Average input tokens" source={item.fieldSources?.inputTokens} error={errors[`${item.id}-inputTokens`]}>
                  <input aria-label="Average input tokens" type="number" min="1" value={item.inputTokens} onChange={(event) => updateWorkload(item.id, "inputTokens", event.target.value)} placeholder="800" />
                </Field>
                <Field id={item.id} label="Average output tokens" source={item.fieldSources?.outputTokens} error={errors[`${item.id}-outputTokens`]}>
                  <input aria-label="Average output tokens" type="number" min="1" value={item.outputTokens} onChange={(event) => updateWorkload(item.id, "outputTokens", event.target.value)} placeholder="300" />
                </Field>
                <Field id={item.id} label="Task type" source={item.fieldSources?.taskType} error={errors[`${item.id}-taskType`]}>
                  <select aria-label="Task type" value={item.taskType} onChange={(event) => updateWorkload(item.id, "taskType", event.target.value)}>
                    <option value="">Select task</option>
                    {TASK_TYPES.map((task) => <option key={task}>{task}</option>)}
                  </select>
                </Field>
                <Field id={item.id} label="Quality requirement" source={item.fieldSources?.quality} error={errors[`${item.id}-quality`]}>
                  <select aria-label="Quality requirement" value={item.quality} onChange={(event) => updateWorkload(item.id, "quality", event.target.value)}>
                    <option value="">Select requirement</option>
                    {QUALITY_OPTIONS.map((quality) => <option key={quality}>{quality}</option>)}
                  </select>
                </Field>
                <Field id={item.id} label="Repeated input prefix" source={item.fieldSources?.repeatedPrefixPercentage} error={errors[`${item.id}-repeatedPrefixPercentage`]} suffix="%">
                  <input aria-label="Repeated input prefix" type="number" min="0" max="100" value={item.repeatedPrefixPercentage} onChange={(event) => updateWorkload(item.id, "repeatedPrefixPercentage", event.target.value)} placeholder="25" />
                </Field>
                <Field id={item.id} label="Batch-eligible requests" source={item.fieldSources?.batchPercentage} error={errors[`${item.id}-batchPercentage`]} suffix="%">
                  <input aria-label="Batch-eligible requests" type="number" min="0" max="100" value={item.batchPercentage} onChange={(event) => updateWorkload(item.id, "batchPercentage", event.target.value)} placeholder="20" />
                </Field>
              </div>
            </section>
          ))}
          <div className="form-actions">
            <button className="button secondary" type="button" onClick={addWorkload}><Plus size={18} /> Add workload</button>
            <button className="button primary" type="submit" disabled={isSubmitting || isLoadingModels || Boolean(catalogueError)}>
              {isSubmitting ? <><LoaderCircle className="spinner" size={18} /> Calculating...</> : "Calculate costs"}
            </button>
          </div>
        </form>
      </main>
    </>
  );
}

function Field({ id, label, source, error, suffix, children }) {
  const fieldId = `${id}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const describedControl = cloneElement(children, {
    id: fieldId,
    "aria-describedby": error ? `${fieldId}-error` : undefined,
    "aria-invalid": error ? "true" : undefined,
  });

  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}{source && source !== "user-provided" && <small aria-hidden="true" className={`source-tag ${source}`}>{source === "explicit" ? "User provided" : source === "inferred" ? "AI inferred" : "Missing"}</small>}</label>
      <div className={suffix ? "input-with-suffix" : ""}>
        {describedControl}
        {suffix && <span className="suffix" aria-hidden="true">{suffix}</span>}
      </div>
      {error && <small id={`${fieldId}-error`} className="field-error" role="alert">{error}</small>}
    </div>
  );
}
