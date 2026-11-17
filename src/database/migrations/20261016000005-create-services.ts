import { DataTypes } from "sequelize";
import { idColumn, timestamps } from "../helpers/columns.js";
import { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.createTable("services", {
    id: idColumn,
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    default_price: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    ...timestamps,
  });
};
export const down: Migration = async ({ context: qi }) => {
  await qi.dropTable("services");
};
