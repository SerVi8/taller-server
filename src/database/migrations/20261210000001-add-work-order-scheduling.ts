import { DataTypes } from "sequelize";
import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  const tableDesc = await qi.describeTable("work_orders");

  if (!tableDesc.scheduled_date) {
    await qi.addColumn("work_orders", "scheduled_date", {
      type: DataTypes.DATEONLY,
      allowNull: true,
    });
  }

  if (!tableDesc.board_position) {
    await qi.addColumn("work_orders", "board_position", {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });
  }

  if (!tableDesc.needs_reschedule) {
    await qi.addColumn("work_orders", "needs_reschedule", {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
  }

  await qi.sequelize.query(`
    CREATE INDEX IF NOT EXISTS "work_orders_scheduled_date_status"
      ON "work_orders" ("scheduled_date", "status")
  `);
};

export const down: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(`
    DROP INDEX IF EXISTS "work_orders_scheduled_date_status"
  `);

  const tableDesc = await qi.describeTable("work_orders");
  if (tableDesc.needs_reschedule) {
    await qi.removeColumn("work_orders", "needs_reschedule");
  }
  if (tableDesc.board_position) {
    await qi.removeColumn("work_orders", "board_position");
  }
  if (tableDesc.scheduled_date) {
    await qi.removeColumn("work_orders", "scheduled_date");
  }
};
