import { Router } from "express";
import * as ctrl from "./inventory.controller.js";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";

export const productRouter = Router();

productRouter.use(requireAuth);

productRouter.get("/", requirePermission("inventory.view"), ctrl.list);
productRouter.get(
  "/alerts",
  requirePermission("inventory.view"),
  ctrl.lowStockAlerts,
);
productRouter.post(
  "/",
  requirePermission("inventory.manage_products"),
  ctrl.create,
);
productRouter.get("/:id", requirePermission("inventory.view"), ctrl.getById);
productRouter.patch(
  "/:id",
  requirePermission("inventory.manage_products"),
  ctrl.update,
);
productRouter.delete(
  "/:id",
  requirePermission("inventory.manage_products"),
  ctrl.remove,
);

export const stockRouter = Router();
stockRouter.use(requireAuth);

stockRouter.post(
  "/entries",
  requirePermission("inventory.register_entries"),
  ctrl.createEntry,
);
stockRouter.get(
  "/movements",
  requirePermission("inventory.view"),
  ctrl.stockMovements,
);
