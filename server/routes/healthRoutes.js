import { Router } from "express";

const router = Router();

router.get("/health", (request, response) => {
  response.json({
    success: true,
    message: "LLM Cost Optimizer API is running",
  });
});

export default router;
