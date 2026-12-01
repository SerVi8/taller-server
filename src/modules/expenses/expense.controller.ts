import type { Request, Response } from "express";
import { idParamSchema } from "../../shared/schemas/common.schema.js";
import {
  createExpenseSchema,
  listExpensesSchema,
  updateExpenseSchema,
} from "./expense.schema.js";
import * as service from "./expense.service.js";

export const list = async (req: Request, res: Response) => {
  const query = listExpensesSchema.parse(req.query);
  res.json(await service.list(query));
};

export const getById = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  res.json(await service.getById(id));
};

export const create = async (req: Request, res: Response) => {
  const dto = createExpenseSchema.parse(req.body);
  res.status(201).json(await service.create(dto, req.user?.id));
};

export const update = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  const dto = updateExpenseSchema.parse(req.body);
  res.json(await service.update(id, dto));
};

export const remove = async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  await service.remove(id);
  res.status(204).send();
};
