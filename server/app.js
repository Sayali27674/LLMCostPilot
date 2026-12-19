import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import healthRoutes from "./routes/healthRoutes.js";
import modelsRoutes from "./routes/modelsRoutes.js";
import workloadsRoutes from "./routes/workloadsRoutes.js";
import costRoutes from "./routes/costRoutes.js";
import intakeRoutes from "./routes/intakeRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import leadRoutes from "./routes/leadRoutes.js";
import {
  getPersistentPublicReport,
} from "./src/services/reportService.js";
import {
  renderPublicReportHtml,
  renderReportNotFound,
  renderReportUnavailable,
} from "./routes/reportRoutes.js";
import { notFoundHandler } from "./middleware/notFoundHandler.js";
import { errorHandler } from "./middleware/errorHandler.js";

dotenv.config();

const app = express();

app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === "production" ? undefined : false,
}));

const allowedOrigins = (process.env.CORS_ORIGIN
  || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.includes(origin));
  },
}));
app.use(express.json({ limit: "32kb" }));

app.use("/api", healthRoutes);
app.use("/api/models", modelsRoutes);
app.use("/api/workloads", workloadsRoutes);
app.use("/api/cost", costRoutes);
app.use("/api/intake", intakeRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/leads", leadRoutes);

app.get("/report/:publicId", async (request, response) => {
  try {
    const report = await getPersistentPublicReport(request.params.publicId);
    if (!report) return response.status(404).type("html").send(renderReportNotFound());
    return response.status(200).type("html").send(renderPublicReportHtml(report));
  } catch {
    return response.status(503).type("html").send(renderReportUnavailable());
  }
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
