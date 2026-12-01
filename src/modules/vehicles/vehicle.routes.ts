import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./vehicle.controller.js";

export const vehicleRouter = Router();

vehicleRouter.use(requireAuth, requirePermission("clients.view"));

vehicleRouter.get("/", ctrl.list);
vehicleRouter.get("/:idOrPlate/history", ctrl.getClinicalHistory);
