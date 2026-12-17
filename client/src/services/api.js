import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  timeout: 10000,
});

export async function fetchModelCatalogue() {
  const response = await api.get("/models");
  return response.data;
}

export async function validateWorkloads(workloads) {
  const response = await api.post("/workloads/validate", { workloads });
  return response.data;
}

export async function estimateWorkloads(workloads) {
  const response = await api.post("/workloads/estimate", { workloads });
  return response.data;
}

export async function calculateCosts(workloads) {
  const response = await api.post("/cost/calculate", { workloads });
  return response.data;
}

export async function parseWorkloadDescription(description) {
  const response = await api.post("/intake/parse", { description });
  return response.data;
}
