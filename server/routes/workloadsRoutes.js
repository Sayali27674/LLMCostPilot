import { Router } from "express";
import { workloadsRequestSchema } from "../validators/workloadValidator.js";
import { calculateCombinedCost } from "../src/services/costEngine.js";

const router = Router();

router.post("/validate", (request, response) => {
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

  response.json({
    success: true,
    message: "All workload entries are valid.",
    workloads: result.data.workloads,
  });

  router.post("/estimate", (request, response) => {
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

    response.json({
      success: true,
      message: "Workload cost estimates generated.",
      estimate: calculateCombinedCost(result.data.workloads),
    });
  });
});

export default router;
