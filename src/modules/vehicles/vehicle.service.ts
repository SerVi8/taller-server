import { literal, Op, type WhereOptions } from "sequelize";
import {
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderService,
} from "../../database/models/index.js";
import { buildMeta } from "../../shared/schemas/common.schema.js";
import { vehicleErrors } from "./vehicle.errors.js";
import type { ListVehiclesQuery } from "./vehicle.schema.js";

const ACTIVE_ORDER_STATUSES = [
  "open",
  "diagnosis",
  "pending_approval",
  "in_progress",
  "waiting_parts",
] as const;

export const list = async ({
  page,
  limit,
  q,
  status,
  clientId,
}: ListVehiclesQuery) => {
  const where: WhereOptions = {};

  if (status !== "all") {
    Object.assign(where, { active: status === "active" });
  }
  if (clientId) {
    Object.assign(where, { clientId });
  }

  if (q) {
    const like = { [Op.iLike]: `%${q}%` };
    Object.assign(where, {
      [Op.or]: [
        { plate: like },
        { model: like },
        { color: like },
        { "$client.name$": like },
        { "$client.phone$": like },
      ],
    });
  }

  const { rows, count } = await Vehicle.findAndCountAll({
    where,
    attributes: {
      include: [
        [
          literal(`(
            SELECT COUNT(*)::int
            FROM work_orders wo
            WHERE wo.vehicle_id = "Vehicle"."id"
              AND wo.status <> 'cancelled'
          )`),
          "ordersCount",
        ],
        [
          literal(`(
            SELECT MAX(wo.opened_at)
            FROM work_orders wo
            WHERE wo.vehicle_id = "Vehicle"."id"
              AND wo.status <> 'cancelled'
          )`),
          "lastVisitAt",
        ],
        [
          literal(`(
            SELECT MAX(COALESCE(wo.mileage_out, wo.mileage_in))
            FROM work_orders wo
            WHERE wo.vehicle_id = "Vehicle"."id"
              AND wo.status <> 'cancelled'
          )`),
          "lastMileage",
        ],
        [
          literal(`(
            SELECT wo.code
            FROM work_orders wo
            WHERE wo.vehicle_id = "Vehicle"."id"
              AND wo.status IN ('open', 'diagnosis', 'pending_approval', 'in_progress', 'waiting_parts')
            ORDER BY wo.id DESC
            LIMIT 1
          )`),
          "activeOrderCode",
        ],
      ],
    },
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone", "email"],
        required: true,
      },
    ],
    order: [
      [
        literal(`(
          SELECT MAX(wo.opened_at)
          FROM work_orders wo
          WHERE wo.vehicle_id = "Vehicle"."id"
        )`),
        "DESC NULLS LAST",
      ],
      ["plate", "ASC"],
    ],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
    subQuery: false,
  });

  return { data: rows, meta: buildMeta(count, page, limit) };
};

export const getClinicalHistory = async (idOrPlate: string) => {
  const cleaned = decodeURIComponent(idOrPlate).trim();
  const isNumeric = /^\d+$/.test(cleaned);

  const vehicle = await Vehicle.findOne({
    where: isNumeric
      ? { id: Number(cleaned) }
      : { plate: cleaned.toUpperCase() },
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone", "email", "active"],
      },
    ],
  });

  if (!vehicle) {
    throw vehicleErrors.notFound();
  }

  const orders = await WorkOrder.findAll({
    where: { vehicleId: vehicle.id },
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone"],
      },
      {
        association: "services",
      },
      {
        association: "items",
        include: [
          {
            association: "product",
            attributes: ["id", "sku", "name", "unit"],
          },
        ],
      },
    ],
    order: [
      ["openedAt", "DESC"],
      ["id", "DESC"],
      [{ model: WorkOrderService, as: "services" }, "id", "ASC"],
      [{ model: WorkOrderItem, as: "items" }, "id", "ASC"],
    ],
  });

  const nonCancelled = orders.filter((o) => o.status !== "cancelled");
  const closedOrders = orders.filter(
    (o) => o.status === "completed" || o.status === "delivered",
  );
  const activeOrder =
    orders.find((o) =>
      (ACTIVE_ORDER_STATUSES as readonly string[]).includes(o.status),
    ) ?? null;

  const lastMileage = nonCancelled.reduce<number | null>((maxKm, o) => {
    const km = o.mileageOut ?? o.mileageIn;
    if (maxKm === null || km > maxKm) return km;
    return maxKm;
  }, null);

  const totalSpent = nonCancelled.reduce(
    (sum, o) => sum + Number(o.total ?? 0),
    0,
  );

  const latestWithRecommendation = nonCancelled.find(
    (o) => o.recommendations && o.recommendations.trim().length > 0,
  );

  // Calcular productos/insumos habituales utilizados en este vehículo (aceites, filtros, etc.)
  const productMap = new Map<
    number,
    {
      productId: number;
      sku: string;
      name: string;
      unit: string;
      timesUsed: number;
      totalQuantity: number;
      lastUsedAt: Date;
    }
  >();

  for (const order of nonCancelled) {
    const orderItems =
      (
        order as WorkOrder & {
          items?: Array<
            WorkOrderItem & {
              product?: {
                id: number;
                sku: string;
                name: string;
                unit: string | null;
              };
            }
          >;
        }
      ).items ?? [];

    for (const item of orderItems) {
      const existing = productMap.get(item.productId);
      const qty = Number(item.quantity ?? 0);
      if (existing) {
        existing.timesUsed += 1;
        existing.totalQuantity += qty;
        if (order.openedAt > existing.lastUsedAt) {
          existing.lastUsedAt = order.openedAt;
        }
      } else {
        productMap.set(item.productId, {
          productId: item.productId,
          sku: item.product?.sku ?? "PROD",
          name: item.product?.name ?? `Producto #${item.productId}`,
          unit: item.product?.unit || "unid.",
          timesUsed: 1,
          totalQuantity: qty,
          lastUsedAt: order.openedAt,
        });
      }
    }
  }

  const frequentProducts = Array.from(productMap.values())
    .sort(
      (a, b) =>
        b.timesUsed - a.timesUsed ||
        b.lastUsedAt.getTime() - a.lastUsedAt.getTime(),
    )
    .slice(0, 6);

  const firstOrder = nonCancelled[nonCancelled.length - 1] ?? null;
  const latestOrder = nonCancelled[0] ?? null;

  const summary: {
    totalOrders: number;
    closedOrders: number;
    cancelledOrders: number;
    activeOrder: {
      id: number;
      code: string;
      status: string;
      openedAt: Date;
    } | null;
    firstVisitAt: Date | null;
    lastVisitAt: Date | null;
    lastMileage: number | null;
    totalSpent: number;
    lastRecommendation: {
      orderCode: string;
      date: Date;
      text: string;
    } | null;
    frequentProducts: Array<{
      productId: number;
      sku: string;
      name: string;
      unit: string;
      timesUsed: number;
      totalQuantity: number;
      lastUsedAt: Date;
    }>;
  } = {
    totalOrders: nonCancelled.length,
    closedOrders: closedOrders.length,
    cancelledOrders: orders.length - nonCancelled.length,
    activeOrder: activeOrder
      ? {
          id: Number(activeOrder.id),
          code: activeOrder.code,
          status: activeOrder.status,
          openedAt: activeOrder.openedAt,
        }
      : null,
    firstVisitAt: firstOrder?.openedAt ?? null,
    lastVisitAt: latestOrder?.openedAt ?? null,
    lastMileage,
    totalSpent: Number(totalSpent.toFixed(2)),
    lastRecommendation: latestWithRecommendation
      ? {
          orderCode: latestWithRecommendation.code,
          date:
            latestWithRecommendation.completedAt ??
            latestWithRecommendation.openedAt,
          text: latestWithRecommendation.recommendations!,
        }
      : null,
    frequentProducts,
  };

  return {
    vehicle,
    summary,
    orders,
  };
};
