import { randomBytes } from "node:crypto";
import prisma from "../db/prisma.js";
import { calculateCombinedCost } from "./costEngine.js";

export const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{32}$/;

function publicId() {
  return randomBytes(24).toString("base64url");
}

function toNumber(value) {
  return value == null ? null : Number(value);
}

function safeWorkloads(workloads = []) {
  return workloads.map((workload) => ({
    workloadId: workload.workloadId ?? null,
    provider: workload.currentProvider ?? workload.provider ?? null,
    model: workload.currentModel ?? workload.model ?? null,
    currentProvider: workload.currentProvider ?? workload.provider ?? null,
    currentModel: workload.currentModel ?? workload.model ?? null,
    taskType: workload.taskType ?? null,
    quality: workload.quality ?? null,
    monthlyRequests: workload.monthlyRequests ?? null,
    inputTokensPerRequest: workload.inputTokensPerRequest ?? null,
    outputTokensPerRequest: workload.outputTokensPerRequest ?? null,
    monthlyInputTokens: workload.monthlyInputTokens ?? null,
    monthlyOutputTokens: workload.monthlyOutputTokens ?? null,
    currentInputCost: workload.currentInputCost ?? null,
    currentOutputCost: workload.currentOutputCost ?? null,
    currentTotalCost: workload.currentTotalCost ?? null,
    recommendedModel: workload.recommendedModel ?? null,
    recommendedMonthlyCost: workload.recommendedTotalCost ?? null,
    finalOptimizedMonthlyCost: workload.finalOptimizedMonthlyCost ?? workload.recommendedTotalCost ?? null,
    monthlySavings: workload.monthlySavings ?? null,
    annualSavings: workload.annualSavings ?? null,
    savingsPercentage: workload.savingsPercentage ?? null,
    recommendedReason: workload.recommendedReason ?? null,
    recommendedTradeoffs: workload.recommendedTradeoffs ?? [],
    topThreeAlternatives: workload.topThreeAlternatives ?? [],
    optimizationStrategies: workload.optimizationStrategies ?? {},
    calculationStatus: workload.calculationStatus ?? "calculated",
  }));
}

export function serializePublicReport(record) {
  if (!record) return null;

  const resultData = record.resultData && typeof record.resultData === "object"
    ? record.resultData
    : {};

  return {
    publicId: record.publicId,
    createdAt: record.createdAt instanceof Date
      ? record.createdAt.toISOString()
      : record.createdAt,
    currency: "USD",
    currentMonthlyCost: toNumber(record.currentMonthlyCost),
    optimizedMonthlyCost: toNumber(record.optimizedMonthlyCost),
    monthlySavings: toNumber(record.monthlySavings),
    annualSavings: toNumber(record.annualSavings),
    overallSavingsPercentage: resultData.overallSavingsPercentage ?? 0,
    totalWorkloadCount: resultData.totalWorkloadCount ?? resultData.workloads?.length ?? 0,
    breakdownByStrategy: resultData.breakdownByStrategy ?? {},
    workloads: safeWorkloads(resultData.workloads),
    warnings: resultData.warnings ?? [],
    assumptions: resultData.assumptions ?? [],
    totalCurrentMonthlyCost: toNumber(record.currentMonthlyCost),
    totalOptimizedMonthlyCost: toNumber(record.optimizedMonthlyCost),
    totalMonthlySavings: toNumber(record.monthlySavings),
    totalAnnualSavings: toNumber(record.annualSavings),
    workloadsWithUnavailablePricing: resultData.workloadsWithUnavailablePricing ?? [],
  };
}

export async function createPersistentReport(workloads) {
  const calculation = calculateCombinedCost(workloads);
  const result = {
    ...calculation,
    workloads: calculation.workloads.map((workload, index) => ({
      ...workload,
      taskType: workloads[index].taskType,
      quality: workloads[index].quality,
      inputTokensPerRequest: workloads[index].inputTokens,
      outputTokensPerRequest: workloads[index].outputTokens,
    })),
  };
  const data = {
    currentMonthlyCost: result.totalCurrentMonthlyCost,
    optimizedMonthlyCost: result.totalOptimizedMonthlyCost,
    monthlySavings: result.totalMonthlySavings,
    annualSavings: result.totalAnnualSavings,
    resultData: result,
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidateId = publicId();
    try {
      const saved = await prisma.report.create({
        data: { publicId: candidateId, ...data },
      });
      return serializePublicReport(saved);
    } catch (error) {
      if (error.code !== "P2002" || attempt === 2) throw error;
    }
  }

  throw new Error("Could not allocate a public report identifier.");
}

export async function getPersistentPublicReport(candidateId) {
  if (!PUBLIC_ID_PATTERN.test(candidateId)) return null;
  const record = await prisma.report.findUnique({
    where: { publicId: candidateId },
    select: {
      publicId: true,
      createdAt: true,
      currentMonthlyCost: true,
      optimizedMonthlyCost: true,
      monthlySavings: true,
      annualSavings: true,
      resultData: true,
    },
  });
  return serializePublicReport(record);
}
