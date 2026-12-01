import { Router } from "express";
import * as ctrl from "./client.controller.js";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";

export const clientRouter = Router();

clientRouter.use(requireAuth);

clientRouter.get("/", requirePermission("clients.view"), ctrl.list);
clientRouter.post("/", requirePermission("clients.manage"), ctrl.create);
clientRouter.get("/:id", requirePermission("clients.view"), ctrl.getById);
clientRouter.patch("/:id", requirePermission("clients.manage"), ctrl.update);
clientRouter.delete("/:id", requirePermission("clients.manage"), ctrl.remove);
