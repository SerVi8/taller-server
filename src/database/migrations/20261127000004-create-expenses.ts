import { DataTypes } from "sequelize";
import { foreignKey, idColumn, timestamps } from "../helpers/columns.js";
import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.createTable("expenses", {
    id: idColumn,
    expense_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "variable",
    },
    description: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    payment_method: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "cash",
    },
    notes: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    user_id: foreignKey("users", {
      allowNull: true,
      onDelete: "SET NULL",
    }),
    ...timestamps,
  });

  await qi.sequelize.query(`
    CREATE INDEX IF NOT EXISTS "expenses_expense_date" ON "expenses" ("expense_date");
    CREATE INDEX IF NOT EXISTS "expenses_category" ON "expenses" ("category");
  `);

  await qi.sequelize.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'expenses_amount_positive'
      ) THEN
        ALTER TABLE expenses
          ADD CONSTRAINT expenses_amount_positive CHECK (amount > 0);
      END IF;
    END $$;
  `);

  // Habilitar permiso expenses.manage para el rol admin si ya existe la tabla roles
  await qi.sequelize.query(`
    INSERT INTO role_permissions (role_id, permission_key)
    SELECT id, 'expenses.manage' FROM roles WHERE key = 'admin'
    ON CONFLICT (role_id, permission_key) DO NOTHING
  `);
};

export const down: Migration = async ({ context: qi }) => {
  await qi.dropTable("expenses");
};
