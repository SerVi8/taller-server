import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./report.controller.js";

export const reportRouter = Router();

reportRouter.use(requireAuth);

reportRouter.get(
  "/top-services",
  requirePermission("reports.services"),
  ctrl.topServices,
);
reportRouter.get(
  "/income",
  requirePermission("reports.income"),
  ctrl.incomeReport,
);
