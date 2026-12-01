import type { Request, Response } from "express";
import { idParamSchema } from "../../shared/schemas/common.schema.js";
import {
  createRoleSchema,
  updateRolePermissionsSchema,
  updateRoleSchema,
} from "./role.schema.js";
import * as service from "./role.service.js";

export const catalog = (_req: Request, res: Response) => {
  res.json(service.getCatalog());
};

export const list = async (_req: Request, res: Response) => {
  res.json(await service.list());
};

export const create = async (req: Request, res: Response) => {
  const dto = createRoleSchema.parse(req.body);
  res.status(201).json(await service.create(dto));
};

export const update = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  const dto = updateRoleSchema.parse(req.body);
  res.json(await service.update(id, dto));
};

export const updatePermissions = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  const dto = updateRolePermissionsSchema.parse(req.body);
  res.json(await service.updatePermissions(id, dto));
};

export const remove = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  await service.remove(id);
  res.status(204).send();
};
