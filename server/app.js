import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import healthRoutes from "./routes/healthRoutes.js";
import modelsRoutes from "./routes/modelsRoutes.js";
import workloadsRoutes from "./routes/workloadsRoutes.js";
import costRoutes from "./routes/costRoutes.js";
import intakeRoutes from "./routes/intakeRoutes.js";
import { notFoundHandler } from "./middleware/notFoundHandler.js";
import { errorHandler } from "./middleware/errorHandler.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", healthRoutes);
app.use("/api/models", modelsRoutes);
app.use("/api/workloads", workloadsRoutes);
app.use("/api/cost", costRoutes);
app.use("/api/intake", intakeRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
