import { literal, Op, QueryTypes, Transaction, WhereOptions } from "sequelize";
import { Product } from "../../database/models/product.model.js";
import { buildMeta } from "../../shared/schemas/common.schema.js";
import {
  inventoryErrors,
  mapInventoryPersistenceError,
} from "./inventory.errors.js";
import {
  CreateProductDTO,
  ListProductsQuery,
  UpdateProductDTO,
} from "./product.schema.js";
import { sequelize } from "../../config/database.js";
import { StockMovement } from "../../database/models/stock-movement.model.js";
import { omitUndefined } from "../../shared/utils/omitUndefined.js";

const LOW_STOCK_SQL_CONDITION = `(stock <= 0 OR (min_stock > 0 AND stock <= min_stock))`;

export const list = async ({
  page,
  limit,
  q,
  status,
  lowStock,
}: ListProductsQuery) => {
  const andConditions: WhereOptions[] = [];

  if (status !== "all") {
    andConditions.push({ active: status === "active" });
  }

  if (q) {
    const like = { [Op.iLike]: `%${q}%` };
    andConditions.push({
      [Op.or]: [{ sku: like }, { name: like }],
    });
  }

  if (lowStock) {
    andConditions.push(literal(LOW_STOCK_SQL_CONDITION));
  }

  const where: WhereOptions =
    andConditions.length > 0 ? { [Op.and]: andConditions } : {};

  const { rows, count } = await Product.findAndCountAll({
    where,
    order: lowStock
      ? [
          ["stock", "ASC"],
          ["name", "ASC"],
        ]
      : [["name", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return { data: rows, meta: buildMeta(count, page, limit) };
};

export interface LowStockAlertRow {
  id: number;
  sku: string;
  name: string;
  unit: string | null;
  stock: number;
  minStock: number;
  salePrice: number;
}

export const getLowStockAlerts = async () => {
  const items = await sequelize.query<LowStockAlertRow>(
    `
      SELECT
        id,
        sku,
        name,
        unit,
        stock::float AS stock,
        min_stock::float AS "minStock",
        sale_price::float AS "salePrice"
      FROM products
      WHERE active = true
        AND ${LOW_STOCK_SQL_CONDITION}
      ORDER BY
        CASE WHEN stock <= 0 THEN 0 ELSE 1 END ASC,
        (stock - min_stock) ASC,
        name ASC
      LIMIT 50
    `,
    { type: QueryTypes.SELECT },
  );

  const outOfStockCount = items.filter((i) => i.stock <= 0).length;
  const lowStockCount = items.length - outOfStockCount;

  return {
    totalAlerts: items.length,
    outOfStockCount,
    lowStockCount,
    items,
  };
};

export const getById = async (id: number) => {
  const client = await Product.findByPk(id);
  if (!client) throw inventoryErrors.notFound();
  return client;
};
export const create = async (data: CreateProductDTO) => {
  const product = await runProductTransaction(() =>
    sequelize.transaction(async (transaction) => {
      const created = await Product.create(
        {
          sku: data.sku,
          name: data.name,
          description: data.description ?? null,
          unit: data.unit ?? null,
          costPrice: data.costPrice ?? 0,
          salePrice: data.salePrice ?? 0,
          minStock: data.minStock ?? 0,
          active: data.active ?? true,
          stock: data.initialStock ?? 0,
        },
        { transaction },
      );
      if (data.initialStock) {
        await StockMovement.create(
          {
            productId: created.id,
            quantity: String(data.initialStock),
            reason: "adjustment",
            notes: "Stock inicial",
            workOrderId: null,
          },
          { transaction },
        );
      }
      return created;
    }),
  );
  return getById(product.id);
};

export const update = async (id: number, data: UpdateProductDTO) => {
  const product = await Product.findByPk(id);
  if (!product) throw inventoryErrors.notFound();

  await runProductTransaction(() =>
    sequelize.transaction(async (transaction) => {
      await product.update(omitUndefined(data), { transaction });
    }),
  );
  return getById(id);
};

export const remove = async (id: number) => {
  await update(id, { active: false });
};

async function runProductTransaction<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapInventoryPersistenceError(error);
  }
}
