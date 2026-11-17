import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/database.js";
import type { TopServicesQuery } from "./report.schema.js";

interface TopServiceRow {
  serviceName: string;
  usageCount: number;
  completedCount: number;
  ordersCount: number;
  totalRevenue: number;
  avgPrice: number;
}

interface SummaryRow {
  totalUsages: number;
  totalOrders: number;
  totalRevenue: number;
  distinctServices: number;
}

const nextDay = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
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
    sequelize.query<SummaryRow>(summaryQuery, {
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
