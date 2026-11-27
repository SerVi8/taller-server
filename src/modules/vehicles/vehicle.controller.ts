import type { Request, Response } from "express";
import { listVehiclesSchema, vehicleParamSchema } from "./vehicle.schema.js";
import * as service from "./vehicle.service.js";

export const list = async (req: Request, res: Response) => {
  const query = listVehiclesSchema.parse(req.query);
  res.json(await service.list(query));
};

export const getClinicalHistory = async (req: Request, res: Response) => {
  const { idOrPlate } = vehicleParamSchema.parse(req.params);
  res.json(await service.getClinicalHistory(idOrPlate));
};
