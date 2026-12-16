-- CreateTable
CREATE TABLE "Model" (
    "id" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "modelTier" TEXT NOT NULL,
    "inputPricePerMillion" DECIMAL(65,30),
    "outputPricePerMillion" DECIMAL(65,30),
    "cachedInputPricePerMillion" DECIMAL(65,30),
    "contextWindow" INTEGER,
    "qualityTier" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "lastVerified" DATE NOT NULL,
    "pricingBasis" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Model_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Model_provider_modelTier_idx" ON "Model"("provider", "modelTier");

-- CreateIndex
CREATE UNIQUE INDEX "Model_provider_modelId_key" ON "Model"("provider", "modelId");

-- CreateIndex
CREATE INDEX "Lead_email_idx" ON "Lead"("email");

-- CreateIndex
CREATE INDEX "Workload_reportId_idx" ON "Workload"("reportId");

-- CreateIndex
CREATE INDEX "Workload_provider_model_idx" ON "Workload"("provider", "model");

-- AddForeignKey
ALTER TABLE "Workload" ADD CONSTRAINT "Workload_provider_model_fkey" FOREIGN KEY ("provider", "model") REFERENCES "Model"("provider", "modelId") ON DELETE RESTRICT ON UPDATE CASCADE;
