const RESULT_KEY = "llm-cost-optimizer-result";

export function saveCostResult(result) {
  try {
    sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
  } catch {
    // Calculation results can still be shown while the current page remains open.
  }
}

export function loadCostResult() {
  try {
    const saved = sessionStorage.getItem(RESULT_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}
