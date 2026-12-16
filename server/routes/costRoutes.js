import { Router } from "express";
import { workloadsRequestSchema } from "../validators/workloadValidator.js";
import { calculateCombinedCost } from "../src/services/costEngine.js";

const router = Router();

router.post("/calculate", (request, response) => {
  const result = workloadsRequestSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      success: false,
      message: "Please correct the workload fields listed below.",
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const resultCost = calculateCombinedCost(result.data.workloads);
    return response.json({
      success: true,
      message: "Deterministic cost calculation completed.",
      result: resultCost,
    });
  } catch {
    return response.status(500).json({
      success: false,
      message: "Cost calculation could not be completed.",
    });
  }
});

export default router;
