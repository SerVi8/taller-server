import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./service.controller.js";

export const serviceRouter = Router();

serviceRouter.use(requireAuth);

serviceRouter.get("/", requirePermission("services.view"), ctrl.list);
serviceRouter.post("/", requirePermission("services.manage"), ctrl.create);
serviceRouter.get("/:id", requirePermission("services.view"), ctrl.getById);
serviceRouter.patch("/:id", requirePermission("services.manage"), ctrl.update);
serviceRouter.delete(
  "/:id",
  requirePermission("services.manage"),
  ctrl.remove,
);
