import { Router } from "express";
import { requireAuth } from "../../core/middleware/auth.middleware.js";
import { requirePermission } from "../../core/middleware/permission.middleware.js";
import * as ctrl from "./expense.controller.js";

export const expenseRouter = Router();

expenseRouter.use(requireAuth, requirePermission("expenses.manage"));

expenseRouter.get("/", ctrl.list);
expenseRouter.post("/", ctrl.create);
expenseRouter.get("/:id", ctrl.getById);
expenseRouter.patch("/:id", ctrl.update);
expenseRouter.delete("/:id", ctrl.remove);
