import type { Request, Response } from "express";
import { topServicesQuerySchema } from "./report.schema.js";
import * as reportService from "./report.service.js";

export const topServices = async (req: Request, res: Response) => {
  const query = topServicesQuerySchema.parse(req.query);
  res.json(await reportService.getTopServices(query));
};
