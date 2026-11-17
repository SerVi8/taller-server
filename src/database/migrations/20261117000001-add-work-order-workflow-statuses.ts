import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(
    `ALTER TYPE "enum_work_orders_status" ADD VALUE IF NOT EXISTS 'diagnosis'`,
  );
  await qi.sequelize.query(
    `ALTER TYPE "enum_work_orders_status" ADD VALUE IF NOT EXISTS 'pending_approval'`,
  );
};

export const down: Migration = async () => {
  // PostgreSQL enum values cannot be dropped directly without recreating the type.
};
