import { randomUUID } from "node:crypto";
import { Op, type Transaction, type WhereOptions } from "sequelize";
import { sequelize } from "../../config/database.js";
import { ApiError } from "../../core/errors/ApiError.js";
import {
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderService,
  WorkOrderStatusHistory,
} from "../../database/models/index.js";
import type { WorkOrderStatus } from "../../database/models/work-order.model.js";
import { buildMeta } from "../../shared/schemas/common.schema.js";
import { omitUndefined } from "../../shared/utils/omitUndefined.js";
import { moveStock } from "../inventory/stock.service.js";
import {
  mapWorkOrderPersistenceError,
  workOrderErrors,
} from "./work-order.errors.js";
import type {
  BoardQuery,
  CancelOrderDTO,
  CompleteOrderDTO,
  CreateOrderDTO,
  CreateOrderItemDTO,
  CreateOrderServiceDTO,
  ListOrdersQuery,
  LoadQuery,
  ReorderBoardDTO,
  StatusNoteDTO,
  UpdateOrderDTO,
  UpdateOrderItemDTO,
  UpdateOrderServiceDTO,
} from "./work-order.schema.js";

/**
 * Mapa centralizado de transiciones permitidas en la máquina de estados.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<
  WorkOrderStatus,
  readonly WorkOrderStatus[]
> = {
  open: [
    "diagnosis",
    "pending_approval",
    "in_progress",
    "completed",
    "cancelled",
  ],
  diagnosis: ["pending_approval", "in_progress", "completed", "cancelled"],
  pending_approval: ["diagnosis", "in_progress", "cancelled"],
  in_progress: ["waiting_parts", "pending_approval", "completed", "cancelled"],
  waiting_parts: ["in_progress", "pending_approval", "cancelled"],
  completed: ["delivered"],
  delivered: [],
  cancelled: [],
};

const ACTIVE_WORK_ORDER_STATUSES: readonly WorkOrderStatus[] = [
  "open",
  "diagnosis",
  "pending_approval",
  "in_progress",
  "waiting_parts",
];

const AUTO_ADVANCE_STATUSES: readonly WorkOrderStatus[] = [
  "diagnosis",
  "in_progress",
];

const HOLD_STATUSES: readonly WorkOrderStatus[] = [
  "pending_approval",
  "waiting_parts",
];

export const BOARD_LOAD_THRESHOLDS = {
  lowMax: 3,
  mediumMax: 6,
} as const;

const NON_EDITABLE_STATUSES: readonly WorkOrderStatus[] = [
  "completed",
  "delivered",
  "cancelled",
];

export const list = async ({
  page,
  limit,
  q,
  status,
  clientId,
  vehicleId,
  from,
  to,
}: ListOrdersQuery) => {
  const where: WhereOptions = {};

  if (status !== "all") Object.assign(where, { status });
  if (clientId) Object.assign(where, { clientId });
  if (vehicleId) Object.assign(where, { vehicleId });

  if (from || to) {
    Object.assign(where, {
      openedAt: {
        ...(from && { [Op.gte]: new Date(`${from}T00:00:00`) }),
        ...(to && { [Op.lt]: nextDay(to) }),
      },
    });
  }

  if (q) {
    const like = { [Op.iLike]: `%${q}%` };
    Object.assign(where, {
      [Op.or]: [
        { code: like },
        { complaint: like },
        { "$vehicle.plate$": like },
        { "$vehicle.model$": like },
        { "$client.name$": like },
        { "$client.phone$": like },
      ],
    });
  }

  const { rows, count } = await WorkOrder.findAndCountAll({
    where,
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone", "email"],
        required: true,
      },
      {
        association: "vehicle",
        attributes: ["id", "plate", "model", "year", "color"],
        required: true,
      },
    ],
    order: [
      ["openedAt", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
    subQuery: false,
  });

  return { data: rows, meta: buildMeta(count, page, limit) };
};

export const getById = async (idOrCode: number | string) => {
  const isNumeric = typeof idOrCode === "number" || /^\d+$/.test(idOrCode);
  const order = await WorkOrder.findOne({
    where: isNumeric
      ? { id: Number(idOrCode) }
      : { code: String(idOrCode).toUpperCase() },
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone", "email", "active"],
      },
      {
        association: "vehicle",
        attributes: ["id", "plate", "model", "year", "color", "active"],
      },
      {
        association: "services",
      },
      {
        association: "items",
        include: [
          {
            association: "product",
            attributes: ["id", "sku", "name", "unit", "salePrice"],
          },
        ],
      },
      {
        association: "stockMovements",
        include: [
          {
            association: "product",
            attributes: ["id", "sku", "name", "unit"],
          },
        ],
      },
      {
        association: "statusHistory",
        include: [
          {
            association: "changedByUser",
            attributes: ["id", "name", "role"],
          },
        ],
      },
    ],
    order: [
      [{ model: WorkOrderService, as: "services" }, "id", "ASC"],
      [{ model: WorkOrderItem, as: "items" }, "id", "ASC"],
      [
        { model: WorkOrderStatusHistory, as: "statusHistory" },
        "createdAt",
        "ASC",
      ],
      [{ model: WorkOrderStatusHistory, as: "statusHistory" }, "id", "ASC"],
    ],
  });

  if (!order) throw workOrderErrors.notFound();
  return order;
};

export const create = async (
  data: CreateOrderDTO,
  userId?: number,
  canDiscount = true,
) => {
  if ((data.discount ?? 0) > 0 && !canDiscount) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "No cuentas con permiso para aplicar descuentos en órdenes de trabajo.",
    );
  }

  const created = await runWorkOrderTransaction(() =>
    sequelize.transaction(async (transaction) => {
      const vehicle = await Vehicle.findByPk(data.vehicleId, { transaction });
      if (!vehicle || !vehicle.active) {
        throw workOrderErrors.vehicleNotFound();
      }

      // Un vehículo no puede tener dos órdenes activas en taller a la vez
      const openOrder = await WorkOrder.findOne({
        where: {
          vehicleId: vehicle.id,
          status: { [Op.in]: [...ACTIVE_WORK_ORDER_STATUSES] },
        },
        transaction,
      });
      if (openOrder) {
        throw workOrderErrors.openOrderConflict(openOrder.code);
      }

      const last = await WorkOrder.findOne({
        where: {
          vehicleId: vehicle.id,
          status: { [Op.in]: ["completed", "delivered"] },
        },
        order: [["completedAt", "DESC"]],
        transaction,
      });
      if (last?.mileageOut && data.mileageIn < last.mileageOut) {
        throw workOrderErrors.invalidMileageIn(last.mileageOut);
      }

      const initialStatus = data.status ?? "open";
      const scheduledDate = data.scheduledDate ?? null;
      const maxPosition = await WorkOrder.max<number, WorkOrder>(
        "boardPosition",
        {
          where: {
            status: { [Op.in]: [...ACTIVE_WORK_ORDER_STATUSES] },
            scheduledDate,
          },
          transaction,
        },
      );
      const nextPosition = Number.isFinite(maxPosition) ? maxPosition + 1 : 0;

      const order = await WorkOrder.create(
        {
          code: `TMP-${randomUUID().slice(0, 15)}`,
          vehicleId: vehicle.id,
          clientId: vehicle.clientId, // snapshot del dueño actual
          status: initialStatus,
          mileageIn: data.mileageIn,
          mileageOut: null,
          complaint: data.complaint,
          diagnosis: data.diagnosis ?? null,
          observations: data.observations ?? null,
          recommendations: data.recommendations ?? null,
          discount: data.discount ?? 0,
          total: 0,
          scheduledDate,
          boardPosition: nextPosition,
          needsReschedule: false,
          completedAt: null,
          deliveredAt: null,
        },
        { transaction },
      );

      const code = `OT-${String(order.id).padStart(6, "0")}`;

      if (data.services.length > 0) {
        await WorkOrderService.bulkCreate(
          data.services.map((service) => ({
            workOrderId: order.id,
            serviceId: service.serviceId ?? null,
            title: service.title ?? null,
            description: service.description,
            price: service.price,
            complete: service.complete ?? false,
          })),
          { transaction },
        );
      }

      for (const item of data.items) {
        const product = await moveStock({
          productId: item.productId,
          quantity: -item.quantity,
          reason: "work_order",
          workOrderId: order.id,
          notes: `Orden ${code}`,
          transaction,
        });

        const unitCost = Number(product.costPrice);
        const unitPrice = item.unitPrice ?? Number(product.salePrice);

        await WorkOrderItem.create(
          {
            workOrderId: order.id,
            productId: item.productId,
            quantity: item.quantity,
            unitCost,
            unitPrice,
          },
          { transaction },
        );
      }

      await order.update({ code }, { transaction });
      await recalculateOrderTotal(order, transaction, {
        strictDiscount: data.services.length > 0 || data.items.length > 0,
      });

      await recordStatusHistory({
        workOrderId: order.id,
        fromStatus: null,
        toStatus: initialStatus,
        userId,
        note: "Recepción del vehículo y apertura de orden",
        transaction,
      });

      return order;
    }),
  );

  return getById(created.id);
};

export const update = async (
  id: number,
  data: UpdateOrderDTO,
  canDiscount = true,
) => {
  await runWorkOrderTransaction(() =>
    sequelize.transaction(async (transaction) => {
      const order = await getEditableOrder(id, transaction);
      if (
        data.discount !== undefined &&
        Number(data.discount) !== Number(order.discount ?? 0) &&
        !canDiscount
      ) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "No cuentas con permiso para modificar el descuento de la orden.",
        );
      }
      const updates = omitUndefined(data);
      if (data.scheduledDate !== undefined) {
        Object.assign(updates, { needsReschedule: false });
      }
      await order.update(updates, { transaction });
      await recalculateOrderTotal(order, transaction, {
        strictDiscount: data.discount !== undefined,
      });
    }),
  );

  return getById(id);
};

// Transiciones de estado gobernadas por ALLOWED_STATUS_TRANSITIONS

export const diagnose = async (
  id: number,
  data: StatusNoteDTO,
  userId?: number,
) => {
  await transitionOrderStatus({
    id,
    targetStatus: "diagnosis",
    userId,
    note: data.note,
  });
  return getById(id);
};

export const quote = async (
  id: number,
  data: StatusNoteDTO,
  userId?: number,
) => {
  await transitionOrderStatus({
    id,
    targetStatus: "pending_approval",
    userId,
    note: data.note,
  });
  return getById(id);
};

export const start = async (
  id: number,
  data: StatusNoteDTO,
  userId?: number,
) => {
  await transitionOrderStatus({
    id,
    targetStatus: "in_progress",
    userId,
    note: data.note,
  });
  return getById(id);
};

export const waitParts = async (
  id: number,
  data: StatusNoteDTO,
  userId?: number,
) => {
  await transitionOrderStatus({
    id,
    targetStatus: "waiting_parts",
    userId,
    note: data.note,
  });
  return getById(id);
};

export const complete = async (
  id: number,
  data: CompleteOrderDTO,
  userId?: number,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await findOrderOrFail(id, transaction);
    const fromStatus = order.status;
    assertValidTransition(fromStatus, "completed");

    if (data.mileageOut < order.mileageIn) {
      throw workOrderErrors.invalidMileageOut(order.mileageIn);
    }

    await order.update(
      {
        status: "completed",
        mileageOut: data.mileageOut,
        completedAt: new Date(),
        needsReschedule: false,
      },
      { transaction },
    );

    await recordStatusHistory({
      workOrderId: order.id,
      fromStatus,
      toStatus: "completed",
      userId,
      note:
        data.note ??
        `Trabajo finalizado (${data.mileageOut.toLocaleString("es-BO")} km)`,
      transaction,
    });
  });

  return getById(id);
};

export const deliver = async (
  id: number,
  data: StatusNoteDTO,
  userId?: number,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await findOrderOrFail(id, transaction);
    const fromStatus = order.status;
    assertValidTransition(fromStatus, "delivered");

    await order.update(
      {
        status: "delivered",
        deliveredAt: new Date(),
        needsReschedule: false,
      },
      { transaction },
    );

    await recordStatusHistory({
      workOrderId: order.id,
      fromStatus,
      toStatus: "delivered",
      userId,
      note: data.note ?? "Vehículo entregado al cliente",
      transaction,
    });
  });

  return getById(id);
};

export const cancel = async (
  id: number,
  data: CancelOrderDTO,
  userId?: number,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await findOrderOrFail(id, transaction);
    const fromStatus = order.status;
    assertValidTransition(fromStatus, "cancelled");

    const items = await WorkOrderItem.findAll({
      where: { workOrderId: order.id },
      transaction,
    });

    for (const item of items) {
      const qty = Number(item.quantity);
      if (qty > 0) {
        await moveStock({
          productId: item.productId,
          quantity: qty,
          reason: "return",
          workOrderId: order.id,
          unitCost: String(item.unitCost),
          notes: `Cancelación ${order.code}: ${data.reason}`,
          transaction,
        });
      }
    }

    const cancelNote = `[Cancelada]: ${data.reason}`;
    const observations = order.observations
      ? `${order.observations}\n${cancelNote}`
      : cancelNote;

    await order.update(
      {
        status: "cancelled",
        observations,
        needsReschedule: false,
      },
      { transaction },
    );

    await recordStatusHistory({
      workOrderId: order.id,
      fromStatus,
      toStatus: "cancelled",
      userId,
      note: data.reason,
      transaction,
    });
  });

  return getById(id);
};

// Servicios de la orden

export const addService = async (
  orderId: number,
  data: CreateOrderServiceDTO,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);

    await WorkOrderService.create(
      {
        workOrderId: order.id,
        serviceId: data.serviceId ?? null,
        title: data.title ?? null,
        description: data.description,
        price: data.price,
        complete: data.complete ?? false,
      },
      { transaction },
    );

    await recalculateOrderTotal(order, transaction);
  });

  return getById(orderId);
};

export const updateService = async (
  orderId: number,
  serviceId: number,
  data: UpdateOrderServiceDTO,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);
    const serviceRow = await WorkOrderService.findOne({
      where: { id: serviceId, workOrderId: order.id },
      transaction,
    });
    if (!serviceRow) throw workOrderErrors.serviceNotFound();

    await serviceRow.update(omitUndefined(data), { transaction });
    await recalculateOrderTotal(order, transaction);
  });

  return getById(orderId);
};

export const removeService = async (orderId: number, serviceId: number) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);
    const serviceRow = await WorkOrderService.findOne({
      where: { id: serviceId, workOrderId: order.id },
      transaction,
    });
    if (!serviceRow) throw workOrderErrors.serviceNotFound();

    await serviceRow.destroy({ transaction });
    await recalculateOrderTotal(order, transaction);
  });
};

// Ítems / Productos de la orden

export const addItem = async (orderId: number, data: CreateOrderItemDTO) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);

    const existing = await WorkOrderItem.findOne({
      where: { workOrderId: order.id, productId: data.productId },
      transaction,
    });
    if (existing) {
      throw workOrderErrors.itemAlreadyExists();
    }

    const product = await moveStock({
      productId: data.productId,
      quantity: -data.quantity,
      reason: "work_order",
      workOrderId: order.id,
      notes: `Orden ${order.code}`,
      transaction,
    });

    await WorkOrderItem.create(
      {
        workOrderId: order.id,
        productId: data.productId,
        quantity: data.quantity,
        unitCost: Number(product.costPrice),
        unitPrice: data.unitPrice ?? Number(product.salePrice),
      },
      { transaction },
    );

    await recalculateOrderTotal(order, transaction);
  });

  return getById(orderId);
};

export const updateItem = async (
  orderId: number,
  itemId: number,
  data: UpdateOrderItemDTO,
) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);
    const item = await WorkOrderItem.findOne({
      where: { id: itemId, workOrderId: order.id },
      transaction,
    });
    if (!item) throw workOrderErrors.itemNotFound();

    const currentQty = Number(item.quantity);
    const diff = data.quantity - currentQty;

    if (diff !== 0) {
      await moveStock({
        productId: item.productId,
        quantity: -diff, // diff > 0 => sale más stock (-diff); diff < 0 => devuelve stock (+|diff|)
        reason: diff > 0 ? "work_order" : "return",
        workOrderId: order.id,
        unitCost: diff < 0 ? String(item.unitCost) : null,
        notes:
          diff > 0
            ? `Aumento de cantidad en orden ${order.code}`
            : `Devolución parcial en orden ${order.code}`,
        transaction,
      });
    }

    await item.update(
      {
        quantity: data.quantity,
        ...(data.unitPrice !== undefined && { unitPrice: data.unitPrice }),
      },
      { transaction },
    );

    await recalculateOrderTotal(order, transaction);
  });

  return getById(orderId);
};

export const removeItem = async (orderId: number, itemId: number) => {
  await sequelize.transaction(async (transaction) => {
    const order = await getEditableOrder(orderId, transaction);
    const item = await WorkOrderItem.findOne({
      where: { id: itemId, workOrderId: order.id },
      transaction,
    });
    if (!item) throw workOrderErrors.itemNotFound();

    const qty = Number(item.quantity);
    if (qty > 0) {
      await moveStock({
        productId: item.productId,
        quantity: qty, // positivo: suma de vuelta al stock
        reason: "return",
        workOrderId: order.id,
        unitCost: String(item.unitCost),
        notes: `Eliminación de ítem en orden ${order.code}`,
        transaction,
      });
    }

    await item.destroy({ transaction });
    await recalculateOrderTotal(order, transaction);
  });
};

// Helpers internos

function assertValidTransition(from: WorkOrderStatus, to: WorkOrderStatus) {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw workOrderErrors.invalidTransition(from, to);
  }
}

async function transitionOrderStatus(params: {
  id: number;
  targetStatus: WorkOrderStatus;
  userId?: number | undefined;
  note?: string | null | undefined;
}) {
  await sequelize.transaction(async (transaction) => {
    const order = await findOrderOrFail(params.id, transaction);
    const fromStatus = order.status;
    assertValidTransition(fromStatus, params.targetStatus);

    const shouldFlagReschedule =
      params.targetStatus === "in_progress" &&
      HOLD_STATUSES.includes(fromStatus) &&
      (!order.scheduledDate || order.scheduledDate < getEffectiveToday());

    await order.update(
      {
        status: params.targetStatus,
        ...(shouldFlagReschedule ? { needsReschedule: true } : {}),
      },
      { transaction },
    );

    await recordStatusHistory({
      workOrderId: order.id,
      fromStatus,
      toStatus: params.targetStatus,
      userId: params.userId,
      note: params.note ?? null,
      transaction,
    });
  });
}

async function recordStatusHistory(params: {
  workOrderId: number;
  fromStatus: WorkOrderStatus | null;
  toStatus: WorkOrderStatus;
  userId?: number | undefined;
  note?: string | null | undefined;
  transaction: Transaction;
}) {
  await WorkOrderStatusHistory.create(
    {
      workOrderId: params.workOrderId,
      fromStatus: params.fromStatus,
      toStatus: params.toStatus,
      changedBy: params.userId ?? null,
      note: params.note?.trim() ? params.note.trim() : null,
    },
    { transaction: params.transaction },
  );
}

async function findOrderOrFail(
  id: number,
  transaction: Transaction,
): Promise<WorkOrder> {
  const order = await WorkOrder.findByPk(id, { transaction });
  if (!order) throw workOrderErrors.notFound();
  return order;
}

async function getEditableOrder(
  id: number,
  transaction: Transaction,
): Promise<WorkOrder> {
  const order = await findOrderOrFail(id, transaction);
  if (NON_EDITABLE_STATUSES.includes(order.status)) {
    throw workOrderErrors.orderNotEditable();
  }
  return order;
}

async function recalculateOrderTotal(
  order: WorkOrder,
  transaction: Transaction,
  options?: { strictDiscount?: boolean },
) {
  const [services, items] = await Promise.all([
    WorkOrderService.findAll({
      where: { workOrderId: order.id },
      transaction,
    }),
    WorkOrderItem.findAll({
      where: { workOrderId: order.id },
      transaction,
    }),
  ]);

  const servicesSubtotal = services.reduce(
    (acc, service) => acc + Number(service.price),
    0,
  );
  const itemsSubtotal = items.reduce(
    (acc, item) => acc + Number(item.quantity) * Number(item.unitPrice),
    0,
  );

  const subtotal = servicesSubtotal + itemsSubtotal;
  const discount = Number(order.discount ?? 0);

  if (options?.strictDiscount && subtotal > 0 && discount > subtotal) {
    throw workOrderErrors.invalidDiscount();
  }

  const total = Math.max(0, Number((subtotal - discount).toFixed(2)));
  await order.update({ total }, { transaction });
}

async function runWorkOrderTransaction<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapWorkOrderPersistenceError(error);
  }
}

const nextDay = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
};

// Tablero semanal y carga diaria

export const getBoard = async ({ weekStart }: BoardQuery) => {
  const today = formatLocalIsoDate(new Date());
  const effectiveToday = getEffectiveToday();
  const normalizedWeekStart = getMondayOfWeek(weekStart ?? effectiveToday);
  const weekDates = Array.from({ length: 6 }, (_, i) =>
    addIsoDays(normalizedWeekStart, i),
  );
  const weekEnd = weekDates[weekDates.length - 1]!;

  const activeOrders = await WorkOrder.findAll({
    where: {
      status: { [Op.in]: [...ACTIVE_WORK_ORDER_STATUSES] },
    },
    include: [
      {
        association: "client",
        attributes: ["id", "name", "phone", "email"],
        required: true,
      },
      {
        association: "vehicle",
        attributes: ["id", "plate", "model", "year", "color"],
        required: true,
      },
      {
        association: "services",
        attributes: ["id", "title", "description", "price", "complete"],
      },
    ],
    order: [
      ["boardPosition", "ASC"],
      ["id", "ASC"],
      [{ model: WorkOrderService, as: "services" }, "id", "ASC"],
    ],
  });

  const dayMap = new Map<string, WorkOrder[]>();
  for (const date of weekDates) {
    dayMap.set(date, []);
  }
  const unscheduled: WorkOrder[] = [];

  for (const order of activeOrders) {
    const effectiveDate = resolveEffectiveDate(order, effectiveToday);
    if (!effectiveDate) {
      unscheduled.push(order);
      continue;
    }

    if (order.needsReschedule && effectiveDate < normalizedWeekStart) {
      unscheduled.push(order);
      continue;
    }

    const bucket = dayMap.get(effectiveDate);
    if (bucket) {
      bucket.push(order);
    }
  }

  return {
    weekStart: normalizedWeekStart,
    weekEnd,
    today,
    effectiveToday,
    thresholds: BOARD_LOAD_THRESHOLDS,
    days: weekDates.map((date) => ({
      date,
      orders: dayMap.get(date) ?? [],
    })),
    unscheduled,
  };
};

export const getLoad = async ({ from, to }: LoadQuery) => {
  const effectiveToday = getEffectiveToday();

  const activeOrders = await WorkOrder.findAll({
    where: {
      status: { [Op.in]: [...ACTIVE_WORK_ORDER_STATUSES] },
      scheduledDate: { [Op.ne]: null },
    },
    attributes: ["id", "status", "scheduledDate", "needsReschedule"],
  });

  const counts: Record<string, number> = {};

  for (const order of activeOrders) {
    const effectiveDate = resolveEffectiveDate(order, effectiveToday);
    if (!effectiveDate) continue;
    if (effectiveDate < from || effectiveDate > to) continue;
    counts[effectiveDate] = (counts[effectiveDate] ?? 0) + 1;
  }

  return {
    counts,
    thresholds: BOARD_LOAD_THRESHOLDS,
  };
};

export const reorderBoard = async ({
  orderId,
  scheduledDate,
  orderedIds,
}: ReorderBoardDTO) => {
  await runWorkOrderTransaction(() =>
    sequelize.transaction(async (transaction) => {
      const order = await getEditableOrder(orderId, transaction);

      await order.update(
        {
          scheduledDate,
          needsReschedule: false,
        },
        { transaction },
      );

      const uniqueIds = Array.from(new Set(orderedIds));
      if (!uniqueIds.includes(orderId)) {
        uniqueIds.push(orderId);
      }

      for (let index = 0; index < uniqueIds.length; index++) {
        const targetId = uniqueIds[index]!;
        await WorkOrder.update(
          { boardPosition: index },
          {
            where: {
              id: targetId,
              status: { [Op.in]: [...ACTIVE_WORK_ORDER_STATUSES] },
            },
            transaction,
          },
        );
      }
    }),
  );

  return { ok: true };
};

function resolveEffectiveDate(
  order: Pick<WorkOrder, "status" | "scheduledDate" | "needsReschedule">,
  effectiveToday: string,
): string | null {
  if (!order.scheduledDate) return null;
  if (order.needsReschedule) return order.scheduledDate;
  if (
    AUTO_ADVANCE_STATUSES.includes(order.status) &&
    order.scheduledDate < effectiveToday
  ) {
    return effectiveToday;
  }
  return order.scheduledDate;
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

function addIsoDays(isoDate: string, days: number): string {
  const date = parseIsoDate(isoDate);
  date.setDate(date.getDate() + days);
  return formatLocalIsoDate(date);
}

function getEffectiveToday(): string {
  const now = new Date();
  if (now.getDay() === 0) {
    now.setDate(now.getDate() + 1);
  }
  return formatLocalIsoDate(now);
}

function getMondayOfWeek(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return formatLocalIsoDate(date);
}
