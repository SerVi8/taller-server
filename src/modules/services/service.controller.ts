import type { Request, Response } from "express";
import { idParamSchema } from "../../shared/schemas/common.schema.js";
import {
  createServiceSchema,
  listServicesSchema,
  updateServiceSchema,
} from "./service.schema.js";
import * as service from "./service.service.js";

export const list = async (req: Request, res: Response) => {
  res.json(await service.list(listServicesSchema.parse(req.query)));
};

export const getById = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  res.json(await service.getById(id));
};

export const create = async (req: Request, res: Response) => {
  const created = await service.create(createServiceSchema.parse(req.body));
  res.status(201).json(created);
};

export const update = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  const data = updateServiceSchema.parse(req.body);
  res.json(await service.update(id, data));
};

export const remove = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  await service.remove(id);
  res.status(204).send();
};
