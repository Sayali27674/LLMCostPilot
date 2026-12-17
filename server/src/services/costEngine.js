import { MODEL_CATALOGUE } from "../data/modelCatalogue.js";

export const ROUTING_SHARE = 0.30;
export const CACHED_INPUT_SHARE = 0.50;
export const COMMITTED_CAPACITY_RATE = 0.80;

const ROUTABLE_TASKS = new Set([
  "Chat",
  "Classification / Extraction",
  "Summarization",
  "RAG / Q&A",
]);

export function calculateModelCost(workload, model) {
  if (!model || model.inputPricePerMillion == null || model.outputPricePerMillion == null) {
    return null;
  }

  const monthlyRequests = workload.monthlyRequests ?? 0;
  const monthlyInputTokens = monthlyRequests * workload.inputTokens;
  const monthlyOutputTokens = monthlyRequests * workload.outputTokens;
  const inputCost = (monthlyInputTokens / 1_000_000) * model.inputPricePerMillion;
  const outputCost = (monthlyOutputTokens / 1_000_000) * model.outputPricePerMillion;

  return {
    modelId: model.modelId,
    displayName: model.displayName,
    provider: model.provider,
    monthlyRequests,
    monthlyInputTokens,
    monthlyOutputTokens,
    inputCost,
    outputCost,
    monthlyCost: inputCost + outputCost,
  };
}

export function getPricingUnavailableFields(model) {
  if (!model) return ["model catalogue entry"];
  const missing = [];
  if (model.inputPricePerMillion == null) missing.push("inputPricePerMillion");
  if (model.outputPricePerMillion == null) missing.push("outputPricePerMillion");
  return missing;
}

function qualityIsEligible(requirement, model, taskType) {
  if (requirement === "Must stay frontier") return model.qualityTier === "frontier";
  if (requirement === "Good enough is fine") {
    if (["Classification / Extraction", "Summarization", "RAG / Q&A"].includes(taskType)) {
      return true;
    }
    return model.qualityTier !== "economy";
  }
  if (requirement === "Cheapest that works") {
    if (["Code Generation", "Agentic / Multi-step"].includes(taskType)) {
      return model.qualityTier !== "economy";
    }
    return true;
  }
  return false;
}

function eligibleAlternatives(workload, baseModel) {
  return MODEL_CATALOGUE
    .filter((model) => model.modelId !== baseModel?.modelId)
    .filter((model) => model.inputPricePerMillion != null && model.outputPricePerMillion != null)
    .filter((model) => qualityIsEligible(workload.quality, model, workload.taskType))
    .map((model) => ({ model, cost: calculateModelCost(workload, model) }))
    .filter((candidate) => candidate.cost != null)
    .sort((a, b) => a.cost.monthlyCost - b.cost.monthlyCost);
}

export function calculateCachedCost(workload, model) {
  const baseline = calculateModelCost(workload, model);
  if (!baseline) return null;

  const repeatedShare = workload.repeatedPrefixPercentage / 100;
  const cacheableShare = repeatedShare * CACHED_INPUT_SHARE;
  const cacheableInputTokens = baseline.monthlyInputTokens * cacheableShare;
  const uncachedInputTokens = baseline.monthlyInputTokens - cacheableInputTokens;
  const cacheReadPrice = model.cachedInputPricePerMillion;

  if (cacheableInputTokens <= 0 || cacheReadPrice == null) {
    return {
      monthlyCost: baseline.monthlyCost,
      cacheableInputTokens,
      uncachedInputTokens: baseline.monthlyInputTokens,
      cacheReadCost: 0,
      uncachedInputCost: baseline.inputCost,
      status: cacheableInputTokens <= 0 ? "not-applicable" : "unavailable",
    };
  }

  const uncachedInputCost = (uncachedInputTokens / 1_000_000) * model.inputPricePerMillion;
  const cacheReadCost = (cacheableInputTokens / 1_000_000) * cacheReadPrice;
  const inputCost = uncachedInputCost + cacheReadCost;
  const monthlyCost = inputCost + baseline.outputCost;

  return {
    monthlyCost,
    cacheableInputTokens,
    uncachedInputTokens,
    cacheReadCost,
    uncachedInputCost,
    status: "applied",
  };
}

function calculateTrafficCost(workload, model) {
  const baseline = calculateModelCost(workload, model);
  if (!baseline) return null;

  const cached = calculateCachedCost(workload, model);
  if (!cached) return null;
  return cached;
}

export function calculateWorkloadCost(workload) {
  if (!workload || (workload.monthlyRequests ?? 0) === 0) {
    return {
      workloadId: workload?.id ?? workload?.workloadId ?? null,
      current: null,
      monthlyRequests: 0,
      monthlyInputTokens: 0,
      monthlyOutputTokens: 0,
      currentInputCost: 0,
      currentOutputCost: 0,
      currentTotalCost: 0,
      finalOptimizedMonthlyCost: 0,
      monthlySavings: 0,
      annualSavings: 0,
      savingsPercentage: 0,
      calculationStatus: "zero-traffic",
      warnings: ["Monthly requests are zero; no spending or savings were calculated."],
      assumptions: [],
    };
  }

  const currentModel = MODEL_CATALOGUE.find(
    (model) => model.provider === workload.provider && model.modelId === workload.model,
  );
  const current = calculateModelCost(workload, currentModel);
  const missingFields = getPricingUnavailableFields(currentModel);
  const baseWarnings = [];

  if (!current) {
    baseWarnings.push(`Current model pricing is unavailable: missing ${missingFields.join(", ")}.`);
  }

  const alternatives = currentModel ? eligibleAlternatives(workload, currentModel) : [];
  const cheaper = alternatives.find(
    (candidate) => candidate.cost.monthlyCost < current?.monthlyCost,
  );
  const downgradeModel = cheaper?.model ?? null;
  const downgradeCost = cheaper?.cost ?? current;

  const strategies = {};
  if (!current) {
    strategies.modelDowngrade = {
      status: "unavailable",
      monthlySavings: 0,
      reason: "The current model has missing public per-token pricing.",
    };
  } else if (!downgradeModel) {
    strategies.modelDowngrade = {
      status: "no-suitable-alternative",
      monthlySavings: 0,
      reason: alternatives.length === 0
        ? "No catalogued alternative meets the quality and task suitability rule."
        : "No suitable alternative is cheaper at the entered workload size.",
    };
  } else {
    strategies.modelDowngrade = {
      status: "applied",
      monthlySavings: Math.max(0, current.monthlyCost - downgradeCost.monthlyCost),
      recommendedModel: downgradeModel.modelId,
      reason: "The recommended model is cheaper and meets the workload quality/task rule.",
      tradeoffs: ["Quality tiers are editorial, not benchmark results; validate with representative prompts."],
    };
  }

  let selectedModel = downgradeModel ?? currentModel;
  let preRoutingCost = downgradeCost?.monthlyCost ?? null;
  let routingCost = preRoutingCost;
  let routingModel = null;

  if (!current) {
    strategies.routing = {
      status: "unavailable",
      monthlySavings: 0,
      reason: "The current model's pricing is unavailable.",
      assumedTrafficShare: 0,
    };
  } else if (workload.quality === "Must stay frontier" || !ROUTABLE_TASKS.has(workload.taskType)) {
    strategies.routing = {
      status: "unavailable",
      monthlySavings: 0,
      reason: workload.quality === "Must stay frontier"
        ? "Frontier-quality workloads are not eligible for routing."
        : "The task type is not considered suitable for the routing assumption.",
      assumedTrafficShare: 0,
    };
  } else {
    const selectedCost = calculateModelCost(workload, selectedModel);
    const routedAlternatives = MODEL_CATALOGUE
      .filter((model) => model.modelId !== selectedModel?.modelId)
      .filter((model) => model.inputPricePerMillion != null && model.outputPricePerMillion != null)
      .filter((model) => workload.quality === "Cheapest that works"
        || (workload.quality === "Good enough is fine"
          && model.qualityTier !== "frontier"))
      .map((model) => ({ model, cost: calculateModelCost(workload, model) }))
      .filter((candidate) => candidate.cost?.monthlyCost < selectedCost?.monthlyCost)
      .sort((a, b) => a.cost.monthlyCost - b.cost.monthlyCost);
    routingModel = routedAlternatives[0]?.model ?? null;

    if (!routingModel) {
      strategies.routing = {
        status: "no-suitable-alternative",
        monthlySavings: 0,
        reason: "No cheaper quality-safe model is available for routing.",
        assumedTrafficShare: ROUTING_SHARE,
      };
    } else {
      const routedModelCost = calculateModelCost(
        {
          ...workload,
          monthlyRequests: workload.monthlyRequests * ROUTING_SHARE,
        },
        routingModel,
      );
      const remainingCost = calculateModelCost(
        {
          ...workload,
          monthlyRequests: workload.monthlyRequests * (1 - ROUTING_SHARE),
        },
        selectedModel,
      );
      routingCost = (routedModelCost?.monthlyCost ?? 0) + (remainingCost?.monthlyCost ?? 0);
      strategies.routing = {
        status: "applied",
        monthlySavings: Math.max(0, (current?.monthlyCost ?? 0) - routingCost),
        routedModel: routingModel.modelId,
        assumedTrafficShare: ROUTING_SHARE,
        reason: "A documented 30% routing share is applied only to simple, non-frontier-required task types.",
      };
    }
  }

  const cachingGroups = [];
  let cachingCost = routingCost;
  if (!current || routingCost == null) {
    strategies.caching = {
      status: "unavailable",
      monthlySavings: 0,
      reason: "Baseline or routing model pricing is unavailable.",
    };
  } else {
    if (routingModel) {
      const routedWorkload = {
        ...workload,
        monthlyRequests: workload.monthlyRequests * ROUTING_SHARE,
      };
      const remainingWorkload = {
        ...workload,
        monthlyRequests: workload.monthlyRequests * (1 - ROUTING_SHARE),
      };
      const routedCost = calculateCachedCost(routedWorkload, routingModel);
      const remainingCost = calculateCachedCost(remainingWorkload, selectedModel);
      const beforeCaching = routingCost;
      cachingCost =
        (routedCost?.monthlyCost ?? 0)
        + (remainingCost?.monthlyCost ?? 0);
      cachingGroups.push(routedCost, remainingCost);
      const cacheApplied = [routedCost, remainingCost].some((cost) => cost?.status === "applied");
      if (!cacheApplied) {
        strategies.caching = {
          status: "unavailable",
          monthlySavings: 0,
          reason: "At least one selected model has no verified cache-read price.",
        };
      } else {
        strategies.caching = {
          status: "applied",
          monthlySavings: Math.max(0, beforeCaching - cachingCost),
          cacheHitAssumption: CACHED_INPUT_SHARE,
          reason: "Potentially cacheable repeated prefixes use the selected model's cache-read price.",
          theoreticalOnly: true,
        };
      }
    } else {
      const cost = calculateTrafficCost(workload, selectedModel);
      if (cost?.status === "applied") {
        const beforeCaching = routingCost;
        cachingCost = cost.monthlyCost;
        strategies.caching = {
          status: "applied",
          monthlySavings: Math.max(0, beforeCaching - cachingCost),
          cacheHitAssumption: CACHED_INPUT_SHARE,
          reason: "Potentially cacheable repeated prefixes use the selected model's cache-read price.",
          theoreticalOnly: true,
        };
      } else {
        strategies.caching = {
          status: cost?.status === "not-applicable"
            ? "not-applicable"
            : "unavailable",
          monthlySavings: 0,
          reason: cost?.status === "not-applicable"
            ? "The repeated-prefix percentage is zero."
            : "The selected model has no verified cache-read price.",
        };
      }
    }
  }

  strategies.batch = {
    status: "unavailable",
    monthlySavings: 0,
    reason: "No catalogue field verifies batch eligibility or batch pricing for this model.",
  };

  let finalCost = cachingCost;
  if (finalCost == null) finalCost = current?.monthlyCost ?? null;

  if (finalCost != null) {
    const beforeCommitted = finalCost;
    finalCost *= COMMITTED_CAPACITY_RATE;
    strategies.committedCapacity = {
      status: "applied",
      monthlySavings: Math.max(0, beforeCommitted - finalCost),
      discountRate: 1 - COMMITTED_CAPACITY_RATE,
      reason: "Assignment assumption: 20% off remaining eligible list-price spend.",
      caveat: "Actual availability depends on provider and commercial agreement.",
    };
  } else {
    strategies.committedCapacity = {
      status: "unavailable",
      monthlySavings: 0,
      reason: "No verified current spending is available.",
    };
  }

  const finalOptimizedMonthlyCost = Math.max(0, Math.min(current?.monthlyCost ?? finalCost ?? 0, finalCost ?? 0));
  const monthlySavings = Math.max(0, (current?.monthlyCost ?? 0) - finalOptimizedMonthlyCost);
  const annualSavings = monthlySavings * 12;
  const savingsPercentage = current?.monthlyCost
    ? Math.min(100, (monthlySavings / current.monthlyCost) * 100)
    : 0;

  return {
    workloadId: workload.id ?? workload.workloadId ?? null,
    currentProvider: workload.provider,
    currentModel: workload.model,
    monthlyRequests: workload.monthlyRequests,
    monthlyInputTokens: current?.monthlyInputTokens ?? 0,
    monthlyOutputTokens: current?.monthlyOutputTokens ?? 0,
    currentInputCost: current?.inputCost ?? null,
    currentOutputCost: current?.outputCost ?? null,
    currentTotalCost: current?.monthlyCost ?? null,
    recommendedModel: finalCost == null ? null : (downgradeModel?.modelId ?? currentModel?.modelId ?? null),
    recommendedTotalCost: finalCost == null ? null : finalOptimizedMonthlyCost,
    optimizationStrategies: strategies,
    savingsByStrategy: {
      modelDowngrade: strategies.routing.status === "applied"
        ? 0
        : strategies.modelDowngrade.monthlySavings,
      caching: strategies.caching.monthlySavings,
      batch: 0,
      routing: strategies.routing.monthlySavings,
      committedCapacity: strategies.committedCapacity.monthlySavings,
    },
    finalOptimizedMonthlyCost: finalCost == null ? null : finalOptimizedMonthlyCost,
    monthlySavings: finalCost == null ? 0 : monthlySavings,
    annualSavings: finalCost == null ? 0 : annualSavings,
    savingsPercentage: finalCost == null ? 0 : savingsPercentage,
    calculationStatus: finalCost == null ? "pricing-unavailable" : "calculated",
    warnings: baseWarnings,
    assumptions: [
      "Caching is theoretical: 50% of repeated-prefix traffic is assumed to receive a cache hit.",
      "Model routing uses a 30% routed-traffic share for eligible simple task types.",
      "Committed capacity uses the assignment's assumed 20% discount.",
      "Batch pricing is not applied because the catalogue contains no verified batch rates.",
    ],
    pricingUnavailable: finalCost == null,
    batchDiscountApplied: false,
    current: finalCost == null ? null : current,
    recommendedReason: downgradeModel
      ? "The cheaper eligible model satisfies the selected quality and task rules."
      : current
        ? "No cheaper eligible model was found; the current model remains the safest listed baseline."
        : "Recommendation unavailable because current model pricing is missing.",
    recommendedTradeoffs: downgradeModel
      ? ["Quality labels are editorial and must be validated with representative prompts."]
      : ["No suitable catalogue alternative was identified."],
    recommendedMonthlyCost: downgradeCost?.monthlyCost ?? null,
    alternatives: alternatives.map((candidate) => ({
      modelId: candidate.model.modelId,
      displayName: candidate.model.displayName,
      provider: candidate.model.provider,
      modelTier: candidate.model.modelTier,
      qualityTier: candidate.model.qualityTier,
      monthlyCost: candidate.cost.monthlyCost,
      monthlySavings: current ? Math.max(0, current.monthlyCost - candidate.cost.monthlyCost) : 0,
      advantages: candidate.model.qualityTier === "economy"
        ? ["Lower catalogued token price."]
        : ["Lower catalogued token price than the current model."],
      limitations: candidate.model.qualityTier === "frontier"
        ? ["Quality label is informational; validate on representative prompts."]
        : ["Smaller or different capability tier; validate quality for this task."],
    })),
    topThreeAlternatives: alternatives.slice(0, 3).map((candidate) => ({
      modelId: candidate.model.modelId,
      displayName: candidate.model.displayName,
      provider: candidate.model.provider,
      modelTier: candidate.model.modelTier,
      qualityTier: candidate.model.qualityTier,
      monthlyCost: candidate.cost.monthlyCost,
      monthlySavings: current ? Math.max(0, current.monthlyCost - candidate.cost.monthlyCost) : 0,
      advantages: ["Lower catalogued token price than the current model."],
      limitations: ["Quality is editorial; validate with representative prompts before production use."],
    })),
    cheapest: alternatives[0] ? {
      modelId: alternatives[0].model.modelId,
      displayName: alternatives[0].model.displayName,
      provider: alternatives[0].model.provider,
      monthlyCost: alternatives[0].cost.monthlyCost,
    } : null,
  };
}

export function calculateCombinedCost(workloads) {
  const workloadResults = workloads.map((workload, index) => {
    const result = calculateWorkloadCost(workload);
    if (!result.workloadId) result.workloadId = `workload-${index + 1}`;
    return result;
  });

  const pricedResults = workloadResults.filter((result) => result.currentTotalCost != null);
  const unavailable = workloadResults.filter((result) => result.calculationStatus === "pricing-unavailable");
  const totalCurrentMonthlyCost = pricedResults.reduce(
    (sum, result) => sum + (result.currentTotalCost ?? 0),
    0,
  );
  const totalOptimizedMonthlyCost = pricedResults.reduce(
    (sum, result) => sum + (result.finalOptimizedMonthlyCost ?? 0),
    0,
  );
  const totalMonthlySavings = Math.max(0, totalCurrentMonthlyCost - totalOptimizedMonthlyCost);
  const totalAnnualSavings = totalMonthlySavings * 12;
  const overallSavingsPercentage = totalCurrentMonthlyCost
    ? Math.min(100, (totalMonthlySavings / totalCurrentMonthlyCost) * 100)
    : 0;

  const breakdownByStrategy = {
    modelDowngrade: pricedResults.reduce((sum, result) => sum + result.savingsByStrategy.modelDowngrade, 0),
    caching: pricedResults.reduce((sum, result) => sum + result.savingsByStrategy.caching, 0),
    batch: 0,
    routing: pricedResults.reduce((sum, result) => sum + result.savingsByStrategy.routing, 0),
    committedCapacity: pricedResults.reduce((sum, result) => sum + result.savingsByStrategy.committedCapacity, 0),
  };

  return {
    currency: "USD",
    totalWorkloadCount: workloadResults.length,
    totalCurrentMonthlyCost,
    totalOptimizedMonthlyCost,
    totalMonthlySavings,
    totalAnnualSavings,
    overallSavingsPercentage,
    breakdownByStrategy,
    workloadsWithUnavailablePricing: unavailable.map((result) => ({
      workloadId: result.workloadId,
      missingFields: result.warnings,
    })),
    workloads: workloadResults,
    warnings: unavailable.length
      ? ["One or more workloads have unavailable public per-token pricing and are excluded from combined priced totals."]
      : [],
    assumptions: [
      "The engine uses standard/public list pricing from the existing catalogue.",
      "Caching assumes a 50% cache-hit share for repeated-prefix traffic and is theoretical.",
      "Routing assumes 30% of eligible traffic moves to a cheaper quality-safe model.",
      "Committed capacity uses the assignment's assumed 20% discount and is not provider-verified.",
      "Batch savings are unavailable until verified batch prices or discounts enter the catalogue.",
    ],
    monthlyCost: totalCurrentMonthlyCost,
    annualCost: totalCurrentMonthlyCost * 12,
    monthlySavings: totalMonthlySavings,
    annualSavings: totalAnnualSavings,
  };
}

export function estimateWorkloads(workloads) {
  return calculateCombinedCost(workloads);
}
