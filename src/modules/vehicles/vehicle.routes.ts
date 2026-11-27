import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import * as ctrl from "./vehicle.controller.js";

export const vehicleRouter = Router();

vehicleRouter.use(requireAuth);

vehicleRouter.get("/", ctrl.list);
vehicleRouter.get("/:idOrPlate/history", ctrl.getClinicalHistory);
