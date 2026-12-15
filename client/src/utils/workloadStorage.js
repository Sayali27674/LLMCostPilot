const STORAGE_KEY = "llm-cost-optimizer-workloads";

export function loadWorkloads(fallback) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveWorkloads(workloads) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workloads));
  } catch {
    // The calculator still works when browser storage is unavailable.
  }
}

export function clearWorkloads() {
  localStorage.removeItem(STORAGE_KEY);
}
