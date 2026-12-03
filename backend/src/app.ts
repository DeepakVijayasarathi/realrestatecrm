import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import { errorHandler } from "./middleware/errorHandler";
import { UPLOAD_DIR } from "./middleware/upload";
import { openApiSpec } from "./docs/openapi";
import authRoutes from "./modules/auth/auth.routes";
import usersRoutes from "./modules/users/users.routes";
import leadsRoutes from "./modules/leads/leads.routes";
import propertiesRoutes from "./modules/properties/properties.routes";
import partnersRoutes from "./modules/partners/partners.routes";
import whatsappRoutes from "./modules/whatsapp/whatsapp.routes";
import notificationsRoutes from "./modules/notifications/notifications.routes";
import reportsRoutes from "./modules/reports/reports.routes";
import settingsRoutes from "./modules/settings/settings.routes";
import aiRoutes from "./modules/ai/ai.routes";
import blogRoutes from "./modules/blog/blog.routes";
import integrationsRoutes from "./modules/integrations/integrations.routes";
import agencyRoutes from "./modules/agency/agency.routes";
import marketingRoutes from "./modules/marketing/marketing.routes";
import operationsRoutes from "./modules/operations/operations.routes";
import growthRoutes from "./modules/growth/growth.routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use(cors());
  // `verify` stashes the raw bytes on req.rawBody, needed to check the Meta
  // webhook's HMAC signature over the exact payload sent (not our re-serialized copy).
  app.use(express.json({ limit: "2mb", verify: (req, _res, buf) => { (req as express.Request).rawBody = buf; } }));
  // Uploaded docs (PDF/CSV/XLSX) are only extension-checked, not content-verified like
  // images/videos are (see middleware/upload.ts) — nosniff stops a browser from executing
  // a mislabeled file (e.g. "brochure.pdf" containing HTML/JS) when opened directly.
  app.use("/uploads", (_req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); next(); }, express.static(UPLOAD_DIR));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use("/api/auth", authRoutes);
  app.use("/api/users", usersRoutes);
  app.use("/api/leads", leadsRoutes);
  app.use("/api/properties", propertiesRoutes);
  app.use("/api/partners", partnersRoutes);
  app.use("/api/whatsapp", whatsappRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/reports", reportsRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/blog", blogRoutes);
  app.use("/api/integrations", integrationsRoutes);
  app.use("/api/agency", agencyRoutes);
  app.use("/api/marketing", marketingRoutes);
  app.use("/api/operations", operationsRoutes);
  app.use("/api/growth", growthRoutes);

  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API route not found" });
  });

  app.use(errorHandler);
  return app;
}
