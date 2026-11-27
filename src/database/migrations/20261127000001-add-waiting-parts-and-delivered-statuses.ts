import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(
    `ALTER TYPE "enum_work_orders_status" ADD VALUE IF NOT EXISTS 'waiting_parts'`,
  );
  await qi.sequelize.query(
    `ALTER TYPE "enum_work_orders_status" ADD VALUE IF NOT EXISTS 'delivered'`,
  );
};

export const down: Migration = async () => {
  // Los valores de un ENUM en PostgreSQL no se pueden eliminar directamente sin recrear el tipo.
};
