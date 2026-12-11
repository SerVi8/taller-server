import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./work-order.controller.js";

export const workOrderRouter = Router();

workOrderRouter.use(requireAuth);

workOrderRouter.get("/", requirePermission("orders.view"), ctrl.list);
workOrderRouter.get("/board", requirePermission("orders.view"), ctrl.getBoard);
workOrderRouter.get("/load", requirePermission("orders.view"), ctrl.getLoad);
workOrderRouter.patch(
  "/board/reorder",
  requirePermission("orders.manage"),
  ctrl.reorderBoard,
);
workOrderRouter.post("/", requirePermission("orders.manage"), ctrl.create);
workOrderRouter.get("/:id", requirePermission("orders.view"), ctrl.getById);
workOrderRouter.patch("/:id", requirePermission("orders.manage"), ctrl.update);

// Estado de la orden
workOrderRouter.post(
  "/:id/diagnose",
  requirePermission("orders.manage"),
  ctrl.diagnose,
);
workOrderRouter.post(
  "/:id/quote",
  requirePermission("orders.manage"),
  ctrl.quote,
);
workOrderRouter.post(
  "/:id/start",
  requirePermission("orders.manage"),
  ctrl.start,
);
workOrderRouter.post(
  "/:id/wait-parts",
  requirePermission("orders.manage"),
  ctrl.waitParts,
);
workOrderRouter.post(
  "/:id/complete",
  requirePermission("orders.manage"),
  ctrl.complete,
);
workOrderRouter.post(
  "/:id/deliver",
  requirePermission("orders.manage"),
  ctrl.deliver,
);
workOrderRouter.post(
  "/:id/cancel",
  requirePermission("orders.cancel"),
  ctrl.cancel,
);

// Servicios de la orden
workOrderRouter.post(
  "/:id/services",
  requirePermission("orders.manage"),
  ctrl.addService,
);
workOrderRouter.patch(
  "/:id/services/:serviceId",
  requirePermission("orders.manage"),
  ctrl.updateService,
);
workOrderRouter.delete(
  "/:id/services/:serviceId",
  requirePermission("orders.manage"),
  ctrl.removeService,
);

// Ítems / Productos de la orden
workOrderRouter.post(
  "/:id/items",
  requirePermission("orders.manage"),
  ctrl.addItem,
);
workOrderRouter.patch(
  "/:id/items/:itemId",
  requirePermission("orders.manage"),
  ctrl.updateItem,
);
workOrderRouter.delete(
  "/:id/items/:itemId",
  requirePermission("orders.manage"),
  ctrl.removeItem,
);
