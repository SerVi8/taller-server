import type { Request, Response } from "express";
import {
  incomeReportQuerySchema,
  topServicesQuerySchema,
} from "./report.schema.js";
import * as reportService from "./report.service.js";

export const topServices = async (req: Request, res: Response) => {
  const query = topServicesQuerySchema.parse(req.query);
  res.json(await reportService.getTopServices(query));
};

export const incomeReport = async (req: Request, res: Response) => {
  const query = incomeReportQuerySchema.parse(req.query);
  res.json(await reportService.getIncomeReport(query));
};
