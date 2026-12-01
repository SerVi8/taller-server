import type { Transaction } from "sequelize";
import { Expense, User } from "../models/index.js";
import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseType,
} from "../models/expense.model.js";

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

const SAMPLE_EXPENSES: Array<{
  daysAgo: number;
  category: ExpenseCategory;
  type: ExpenseType;
  description: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  notes: string | null;
}> = [
  {
    daysAgo: 12,
    category: "rent",
    type: "fixed",
    description: "Alquiler mensual del galpón del taller",
    amount: 1800,
    paymentMethod: "transfer",
    notes: "Pago correspondiente al mes actual",
  },
  {
    daysAgo: 9,
    category: "utilities",
    type: "fixed",
    description: "Factura de energía eléctrica (CESSA) y agua (ELAPAS)",
    amount: 340,
    paymentMethod: "qr",
    notes: null,
  },
  {
    daysAgo: 7,
    category: "salaries",
    type: "fixed",
    description: "Adelanto quincenal ayudante de mecánica",
    amount: 900,
    paymentMethod: "cash",
    notes: null,
  },
  {
    daysAgo: 5,
    category: "supplies",
    type: "variable",
    description: "Compra de guantes de nitrilo, gasolina de limpieza y trapos",
    amount: 145,
    paymentMethod: "cash",
    notes: "Insumos generales de patio",
  },
  {
    daysAgo: 2,
    category: "maintenance",
    type: "variable",
    description: "Calibración de sensores de alineadora 3D",
    amount: 250,
    paymentMethod: "qr",
    notes: "Mantenimiento preventivo semestral",
  },
];

export const seedExpenses = async (
  transaction: Transaction,
): Promise<Expense[]> => {
  const existingCount = await Expense.count({ transaction });
  if (existingCount > 0) {
    console.log("ℹ️  Gastos ya existen, omitiendo seeder.");
    return Expense.findAll({ transaction });
  }

  const admin = await User.findOne({ where: { role: "admin" }, transaction });

  const created = await Expense.bulkCreate(
    SAMPLE_EXPENSES.map((item) => ({
      expenseDate: isoDaysAgo(item.daysAgo),
      category: item.category,
      type: item.type,
      description: item.description,
      amount: item.amount,
      paymentMethod: item.paymentMethod,
      notes: item.notes,
      userId: admin?.id ?? null,
    })),
    { transaction },
  );

  console.log(`✅ ${created.length} gastos operativos de prueba creados.`);
  return created;
};
