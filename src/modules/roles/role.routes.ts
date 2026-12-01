import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./role.controller.js";

export const roleRouter = Router();

roleRouter.use(requireAuth);

roleRouter.get("/catalog", ctrl.catalog);
roleRouter.get("/", ctrl.list);
roleRouter.post("/", requirePermission("users.manage"), ctrl.create);
roleRouter.patch("/:id", requirePermission("users.manage"), ctrl.update);
roleRouter.put(
  "/:id/permissions",
  requirePermission("users.manage"),
  ctrl.updatePermissions,
);
roleRouter.delete("/:id", requirePermission("users.manage"), ctrl.remove);
