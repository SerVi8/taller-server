import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from "sequelize";
import { sequelize } from "../../config/database.js";

export const EXPENSE_CATEGORIES = [
  "salaries",
  "rent",
  "utilities",
  "maintenance",
  "supplies",
  "taxes",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_TYPES = ["fixed", "variable"] as const;
export type ExpenseType = (typeof EXPENSE_TYPES)[number];

export const EXPENSE_PAYMENT_METHODS = [
  "cash",
  "qr",
  "transfer",
  "card",
  "other",
] as const;
export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export class Expense extends Model<
  InferAttributes<Expense>,
  InferCreationAttributes<Expense>
> {
  declare id: CreationOptional<number>;
  declare expenseDate: string;
  declare category: ExpenseCategory;
  declare type: CreationOptional<ExpenseType>;
  declare description: string;
  declare amount: number;
  declare paymentMethod: CreationOptional<ExpensePaymentMethod>;
  declare notes: CreationOptional<string | null>;
  declare userId: CreationOptional<ForeignKey<number> | null>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

Expense.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    expenseDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(40),
      allowNull: false,
      validate: {
        isIn: [EXPENSE_CATEGORIES],
      },
    },
    type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "variable",
      validate: {
        isIn: [EXPENSE_TYPES],
      },
    },
    description: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    paymentMethod: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "cash",
      validate: {
        isIn: [EXPENSE_PAYMENT_METHODS],
      },
    },
    notes: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    tableName: "expenses",
    indexes: [{ fields: ["expense_date"] }, { fields: ["category"] }],
  },
);
