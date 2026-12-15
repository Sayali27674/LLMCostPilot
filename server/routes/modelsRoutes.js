import { Router } from "express";
import { getModelsForProvider, MODEL_CATALOGUE, PROVIDERS } from "../src/data/modelCatalogue.js";

const router = Router();

router.get("/", (request, response) => {
  response.json({
    success: true,
    providers: PROVIDERS,
    models: MODEL_CATALOGUE,
  });
});

router.get("/:provider", (request, response) => {
  const providerName = PROVIDERS.find(
    (provider) => provider.toLowerCase() === request.params.provider.toLowerCase()
      || provider.toLowerCase().replace(/\s+/g, "-") === request.params.provider.toLowerCase(),
  );

  if (!providerName) {
    return response.status(404).json({
      success: false,
      message: "Provider not found. Request /api/models to see supported providers.",
    });
  }

  response.json({
    success: true,
    provider: providerName,
    models: getModelsForProvider(providerName),
  });
});

export default router;
