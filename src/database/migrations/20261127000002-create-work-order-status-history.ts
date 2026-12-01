import { DataTypes, fn } from "sequelize";
import { foreignKey, idColumn } from "../helpers/columns.js";
import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  // Normalizar órdenes antiguas que hayan quedado en el estado ambiguo 'price'
  await qi.sequelize.query(
    `UPDATE work_orders SET status = 'pending_approval' WHERE status = 'price'`,
  );

  // Agregar fecha de entrega del vehículo si aún no existe
  const tableDesc = await qi.describeTable("work_orders");
  if (!tableDesc.delivered_at) {
    await qi.addColumn("work_orders", "delivered_at", {
      type: DataTypes.DATE,
      allowNull: true,
    });
  }

  // Crear tabla de historial de transiciones de estado
  await qi.createTable("work_order_status_history", {
    id: idColumn,
    work_order_id: foreignKey("work_orders", { onDelete: "CASCADE" }),
    from_status: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    to_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    changed_by: foreignKey("users", {
      allowNull: true,
      onDelete: "SET NULL",
    }),
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: fn("now"),
    },
  });

  await qi.sequelize.query(`
    CREATE INDEX IF NOT EXISTS "work_order_status_history_work_order_id_created_at"
      ON "work_order_status_history" ("work_order_id", "created_at")
  `);

  // Poblar historial inicial para órdenes existentes que aún no tengan registros
  await qi.sequelize.query(`
    INSERT INTO work_order_status_history (work_order_id, from_status, to_status, changed_by, note, created_at)
    SELECT
      wo.id,
      NULL,
      CASE WHEN wo.status IN ('completed', 'cancelled') THEN 'open' ELSE wo.status::text END,
      NULL,
      'Recepción inicial registrada',
      wo.opened_at
    FROM work_orders wo
    WHERE NOT EXISTS (
      SELECT 1 FROM work_order_status_history h WHERE h.work_order_id = wo.id
    )
  `);

  await qi.sequelize.query(`
    INSERT INTO work_order_status_history (work_order_id, from_status, to_status, changed_by, note, created_at)
    SELECT
      wo.id,
      'open',
      wo.status::text,
      NULL,
      CASE
        WHEN wo.status = 'completed' THEN 'Orden completada'
        ELSE 'Orden cancelada'
      END,
      COALESCE(wo.completed_at, wo.updated_at, wo.opened_at)
    FROM work_orders wo
    WHERE wo.status IN ('completed', 'cancelled')
      AND (SELECT COUNT(*) FROM work_order_status_history h WHERE h.work_order_id = wo.id) = 1
  `);
};

export const down: Migration = async ({ context: qi }) => {
  await qi.dropTable("work_order_status_history");
  const tableDesc = await qi.describeTable("work_orders");
  if (tableDesc.delivered_at) {
    await qi.removeColumn("work_orders", "delivered_at");
  }
};
