import { Router } from "express";
import { healthRouter } from "./health/health.routes.js";
import { authRouter } from "./auth/auth.routes.js";
import { clientRouter } from "./clients/client.routes.js";
import { productRouter, stockRouter } from "./inventory/inventori.routes.js";
import { workOrderRouter } from "./work_orders/work-order.routes.js";
import { userRouter } from "./user/user.routes.js";
import { roleRouter } from "./roles/role.routes.js";
import { serviceRouter } from "./services/service.routes.js";
import { expenseRouter } from "./expenses/expense.routes.js";
import { reportRouter } from "./reports/report.routes.js";
import { vehicleRouter } from "./vehicles/vehicle.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/users", userRouter);
apiRouter.use("/roles", roleRouter);
apiRouter.use("/clients", clientRouter);
apiRouter.use("/vehicles", vehicleRouter);
apiRouter.use("/product", productRouter);
apiRouter.use("/stock", stockRouter);
apiRouter.use("/services", serviceRouter);
apiRouter.use("/expenses", expenseRouter);
apiRouter.use("/reports", reportRouter);
apiRouter.use("/orders", workOrderRouter);
apiRouter.use("/work-orders", workOrderRouter);
