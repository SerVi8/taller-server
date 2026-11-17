import { Op, type WhereOptions } from "sequelize";
import { Service } from "../../database/models/index.js";
import { buildMeta } from "../../shared/schemas/common.schema.js";
import { omitUndefined } from "../../shared/utils/omitUndefined.js";
import { mapServicePersistenceError, serviceErrors } from "./service.errors.js";
import type {
  CreateServiceDto,
  ListServicesQuery,
  UpdateServiceDto,
} from "./service.schema.js";

export const list = async ({
  page,
  limit,
  q,
  status,
}: ListServicesQuery) => {
  const where: WhereOptions = {};

  if (status !== "all") {
    Object.assign(where, { active: status === "active" });
  }

  if (q) {
    const like = { [Op.iLike]: `%${q}%` };
    Object.assign(where, {
      [Op.or]: [{ name: like }, { description: like }],
    });
  }

  const { rows, count } = await Service.findAndCountAll({
    where,
    order: [["name", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return { data: rows, meta: buildMeta(count, page, limit) };
};

export const getById = async (id: number) => {
  const service = await Service.findByPk(id);
  if (!service) throw serviceErrors.notFound();
  return service;
};

export const create = async (data: CreateServiceDto) => {
  const existing = await Service.findOne({ where: { name: data.name } });
  if (existing) throw serviceErrors.duplicateName();

  return runServiceOperation(() =>
    Service.create({
      name: data.name,
      description: data.description ?? null,
      defaultPrice: data.defaultPrice ?? 0,
      active: data.active ?? true,
    }),
  );
};

export const update = async (id: number, data: UpdateServiceDto) => {
  const service = await Service.findByPk(id);
  if (!service) throw serviceErrors.notFound();

  if (data.name && data.name !== service.name) {
    const existing = await Service.findOne({
      where: { name: data.name, id: { [Op.ne]: id } },
    });
    if (existing) throw serviceErrors.duplicateName();
  }

  return runServiceOperation(() => service.update(omitUndefined(data)));
};

export const remove = async (id: number) => {
  await update(id, { active: false });
};

async function runServiceOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapServicePersistenceError(error);
  }
}
