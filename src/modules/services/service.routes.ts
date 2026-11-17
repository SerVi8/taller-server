import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requireRole } from "../../core/middleware/role.middleware.js";
import * as ctrl from "./service.controller.js";

export const serviceRouter = Router();

serviceRouter.use(requireAuth);

serviceRouter.get("/", ctrl.list);
serviceRouter.post("/", ctrl.create);
serviceRouter.get("/:id", ctrl.getById);
serviceRouter.patch("/:id", ctrl.update);
serviceRouter.delete("/:id", requireRole("admin"), ctrl.remove);
