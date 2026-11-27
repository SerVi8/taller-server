import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";
import { sequelize } from "../../config/database.js";
import { WORK_ORDER_STATUS, type WorkOrderStatus } from "./work-order.model.js";

export class WorkOrderStatusHistory extends Model<
  InferAttributes<WorkOrderStatusHistory>,
  InferCreationAttributes<WorkOrderStatusHistory>
> {
  declare id: CreationOptional<number>;
  declare workOrderId: ForeignKey<number>;
  declare fromStatus: WorkOrderStatus | null;
  declare toStatus: WorkOrderStatus;
  declare changedBy: ForeignKey<number> | null;
  declare note: string | null;

  declare readonly createdAt: CreationOptional<Date>;
}

WorkOrderStatusHistory.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    workOrderId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    fromStatus: {
      type: DataTypes.STRING(30),
      allowNull: true,
      validate: {
        isIn: [WORK_ORDER_STATUS],
      },
    },
    toStatus: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: {
        isIn: [WORK_ORDER_STATUS],
      },
    },
    changedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: "work_order_status_history",
    updatedAt: false,
    indexes: [{ fields: ["work_order_id", "created_at"] }],
  },
);
