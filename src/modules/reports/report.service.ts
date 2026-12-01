import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/database.js";
import type {
  IncomeGroupBy,
  IncomeReportQuery,
  TopServicesQuery,
} from "./report.schema.js";

interface TopServiceRow {
  serviceName: string;
  usageCount: number;
  completedCount: number;
  ordersCount: number;
  totalRevenue: number;
  avgPrice: number;
}

interface TopServicesSummaryRow {
  totalUsages: number;
  totalOrders: number;
  totalRevenue: number;
  distinctServices: number;
}

interface IncomeSummaryRow {
  ordersCount: number;
  servicesRevenue: number;
  itemsRevenue: number;
  itemsCost: number;
  totalDiscount: number;
  netRevenue: number;
  grossProfit: number;
  avgTicket: number;
}

interface InProgressSummaryRow {
  inProgressCount: number;
  inProgressTotal: number;
}

interface IncomeBucketRow {
  periodStart: string;
  ordersCount: number;
  servicesRevenue: number;
  itemsRevenue: number;
  totalDiscount: number;
  netRevenue: number;
  itemsCost: number;
  grossProfit: number;
}

interface IncomeOrderRow {
  id: number;
  code: string;
  status: string;
  closedAt: string;
  clientName: string;
  vehiclePlate: string;
  vehicleModel: string | null;
  servicesRevenue: number;
  itemsRevenue: number;
  itemsCost: number;
  discount: number;
  netTotal: number;
  grossProfit: number;
}

const nextDay = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
};

const TRUNC_BY_GROUP: Record<IncomeGroupBy, "day" | "week" | "month"> = {
  day: "day",
  week: "week",
  month: "month",
};

export const getTopServices = async ({
  from,
  to,
  limit,
}: TopServicesQuery) => {
  const conditions: string[] = ["wo.status <> 'cancelled'"];
  const replacements: Record<string, unknown> = { limit };

  if (from) {
    conditions.push("wo.opened_at >= :fromDate");
    replacements.fromDate = new Date(`${from}T00:00:00`);
  }

  if (to) {
    conditions.push("wo.opened_at < :toDate");
    replacements.toDate = nextDay(to);
  }

  const whereClause = conditions.join(" AND ");
  const serviceNameExpr =
    "COALESCE(NULLIF(TRIM(s.name), ''), NULLIF(TRIM(wos.title), ''), TRIM(wos.description))";

  const itemsQuery = `
    SELECT
      MIN(${serviceNameExpr}) AS "serviceName",
      COUNT(*)::int AS "usageCount",
      COUNT(*) FILTER (WHERE wos.complete = true)::int AS "completedCount",
      COUNT(DISTINCT wos.work_order_id)::int AS "ordersCount",
      COALESCE(SUM(wos.price), 0)::float AS "totalRevenue",
      COALESCE(AVG(wos.price), 0)::float AS "avgPrice"
    FROM work_order_services wos
    INNER JOIN work_orders wo ON wo.id = wos.work_order_id
    LEFT JOIN services s ON s.id = wos.service_id
    WHERE ${whereClause}
    GROUP BY LOWER(${serviceNameExpr})
    ORDER BY "usageCount" DESC, "totalRevenue" DESC, "serviceName" ASC
    LIMIT :limit
  `;

  const summaryQuery = `
    SELECT
      COUNT(*)::int AS "totalUsages",
      COUNT(DISTINCT wos.work_order_id)::int AS "totalOrders",
      COALESCE(SUM(wos.price), 0)::float AS "totalRevenue",
      COUNT(DISTINCT LOWER(${serviceNameExpr}))::int AS "distinctServices"
    FROM work_order_services wos
    INNER JOIN work_orders wo ON wo.id = wos.work_order_id
    LEFT JOIN services s ON s.id = wos.service_id
    WHERE ${whereClause}
  `;

  const [data, summaryRows] = await Promise.all([
    sequelize.query<TopServiceRow>(itemsQuery, {
      replacements,
      type: QueryTypes.SELECT,
    }),
    sequelize.query<TopServicesSummaryRow>(summaryQuery, {
      replacements,
      type: QueryTypes.SELECT,
    }),
  ]);

  const summary = summaryRows[0] ?? {
    totalUsages: 0,
    totalOrders: 0,
    totalRevenue: 0,
    distinctServices: 0,
  };

  return {
    data,
    summary,
    period: {
      from: from ?? null,
      to: to ?? null,
    },
  };
};

export const getIncomeReport = async ({
  from,
  to,
  groupBy,
}: IncomeReportQuery) => {
  const closedAtExpr = "COALESCE(wo.completed_at, wo.opened_at)";
  const conditions: string[] = ["wo.status IN ('completed', 'delivered')"];
  const replacements: Record<string, unknown> = {};

  if (from) {
    conditions.push(`${closedAtExpr} >= :fromDate`);
    replacements.fromDate = new Date(`${from}T00:00:00`);
  }

  if (to) {
    conditions.push(`${closedAtExpr} < :toDate`);
    replacements.toDate = nextDay(to);
  }

  const whereClause = conditions.join(" AND ");
  const truncUnit = TRUNC_BY_GROUP[groupBy];

  const baseCte = `
    WITH services_agg AS (
      SELECT
        work_order_id,
        COALESCE(SUM(price), 0)::float AS services_revenue
      FROM work_order_services
      GROUP BY work_order_id
    ),
    items_agg AS (
      SELECT
        work_order_id,
        COALESCE(SUM(quantity * unit_price), 0)::float AS items_revenue,
        COALESCE(SUM(quantity * unit_cost), 0)::float AS items_cost
      FROM work_order_items
      GROUP BY work_order_id
    ),
    closed_orders AS (
      SELECT
        wo.id,
        wo.code,
        wo.status::text AS status,
        ${closedAtExpr} AS closed_at,
        COALESCE(wo.discount, 0)::float AS discount,
        COALESCE(wo.total, 0)::float AS net_total,
        COALESCE(sa.services_revenue, 0)::float AS services_revenue,
        COALESCE(ia.items_revenue, 0)::float AS items_revenue,
        COALESCE(ia.items_cost, 0)::float AS items_cost,
        (COALESCE(wo.total, 0) - COALESCE(ia.items_cost, 0))::float AS gross_profit,
        c.name AS client_name,
        v.plate AS vehicle_plate,
        v.model AS vehicle_model
      FROM work_orders wo
      INNER JOIN clients c ON c.id = wo.client_id
      INNER JOIN vehicles v ON v.id = wo.vehicle_id
      LEFT JOIN services_agg sa ON sa.work_order_id = wo.id
      LEFT JOIN items_agg ia ON ia.work_order_id = wo.id
      WHERE ${whereClause}
    )
  `;

  const summaryQuery = `
    ${baseCte}
    SELECT
      COUNT(*)::int AS "ordersCount",
      COALESCE(SUM(services_revenue), 0)::float AS "servicesRevenue",
      COALESCE(SUM(items_revenue), 0)::float AS "itemsRevenue",
      COALESCE(SUM(items_cost), 0)::float AS "itemsCost",
      COALESCE(SUM(discount), 0)::float AS "totalDiscount",
      COALESCE(SUM(net_total), 0)::float AS "netRevenue",
      COALESCE(SUM(gross_profit), 0)::float AS "grossProfit",
      COALESCE(AVG(net_total), 0)::float AS "avgTicket"
    FROM closed_orders
  `;

  const bucketsQuery = `
    ${baseCte}
    SELECT
      TO_CHAR(DATE_TRUNC('${truncUnit}', closed_at), 'YYYY-MM-DD') AS "periodStart",
      COUNT(*)::int AS "ordersCount",
      COALESCE(SUM(services_revenue), 0)::float AS "servicesRevenue",
      COALESCE(SUM(items_revenue), 0)::float AS "itemsRevenue",
      COALESCE(SUM(discount), 0)::float AS "totalDiscount",
      COALESCE(SUM(net_total), 0)::float AS "netRevenue",
      COALESCE(SUM(items_cost), 0)::float AS "itemsCost",
      COALESCE(SUM(gross_profit), 0)::float AS "grossProfit"
    FROM closed_orders
    GROUP BY DATE_TRUNC('${truncUnit}', closed_at)
    ORDER BY DATE_TRUNC('${truncUnit}', closed_at) ASC
  `;

  const ordersQuery = `
    ${baseCte}
    SELECT
      id,
      code,
      status,
      closed_at AS "closedAt",
      client_name AS "clientName",
      vehicle_plate AS "vehiclePlate",
      vehicle_model AS "vehicleModel",
      services_revenue AS "servicesRevenue",
      items_revenue AS "itemsRevenue",
      items_cost AS "itemsCost",
      discount,
      net_total AS "netTotal",
      gross_profit AS "grossProfit"
    FROM closed_orders
    ORDER BY closed_at DESC, id DESC
    LIMIT 150
  `;

  const inProgressQuery = `
    SELECT
      COUNT(*)::int AS "inProgressCount",
      COALESCE(SUM(total), 0)::float AS "inProgressTotal"
    FROM work_orders
    WHERE status IN ('in_progress', 'waiting_parts')
  `;

  const [summaryRows, series, orders, inProgressRows, expensesTotal] =
    await Promise.all([
      sequelize.query<IncomeSummaryRow>(summaryQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
      sequelize.query<IncomeBucketRow>(bucketsQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
      sequelize.query<IncomeOrderRow>(ordersQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
      sequelize.query<InProgressSummaryRow>(inProgressQuery, {
        type: QueryTypes.SELECT,
      }),
      getExpensesTotalSafe(from, to),
    ]);

  const baseSummary = summaryRows[0] ?? {
    ordersCount: 0,
    servicesRevenue: 0,
    itemsRevenue: 0,
    itemsCost: 0,
    totalDiscount: 0,
    netRevenue: 0,
    grossProfit: 0,
    avgTicket: 0,
  };

  const inProgress = inProgressRows[0] ?? {
    inProgressCount: 0,
    inProgressTotal: 0,
  };

  return {
    summary: {
      ...baseSummary,
      expensesTotal,
      netProfit: Number((baseSummary.grossProfit - expensesTotal).toFixed(2)),
      inProgressCount: inProgress.inProgressCount,
      inProgressTotal: inProgress.inProgressTotal,
    },
    series,
    orders,
    period: {
      from: from ?? null,
      to: to ?? null,
      groupBy,
    },
  };
};

async function getExpensesTotalSafe(
  from?: string,
  to?: string,
): Promise<number> {
  try {
    const conds: string[] = ["1=1"];
    const replacements: Record<string, unknown> = {};
    if (from) {
      conds.push("expense_date >= :from");
      replacements.from = from;
    }
    if (to) {
      conds.push("expense_date <= :to");
      replacements.to = to;
    }

    const rows = await sequelize.query<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0)::float AS total FROM expenses WHERE ${conds.join(" AND ")}`,
      { replacements, type: QueryTypes.SELECT },
    );
    return rows[0]?.total ?? 0;
  } catch {
    return 0;
  }
}
