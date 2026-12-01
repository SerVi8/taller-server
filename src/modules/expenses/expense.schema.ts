import { z } from "zod";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  EXPENSE_TYPES,
} from "../../database/models/expense.model.js";
import {
  optionalText,
  paginationSchema,
} from "../../shared/schemas/common.schema.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const createExpenseSchema = z.object({
  expenseDate: z
    .string()
    .regex(isoDateRegex, "La fecha del gasto debe tener formato YYYY-MM-DD."),
  category: z.enum(EXPENSE_CATEGORIES, {
    message: "Selecciona una categoría válida.",
  }),
  type: z.enum(EXPENSE_TYPES).default("variable"),
  description: z
    .string()
    .trim()
    .min(2, "La descripción del gasto es obligatoria.")
    .max(200),
  amount: z.coerce
    .number()
    .positive("El monto del gasto debe ser mayor a 0."),
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).default("cash"),
  notes: optionalText(500),
});

export const updateExpenseSchema = z.object({
  expenseDate: z
    .string()
    .regex(isoDateRegex, "La fecha del gasto debe tener formato YYYY-MM-DD.")
    .optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  type: z.enum(EXPENSE_TYPES).optional(),
  description: z
    .string()
    .trim()
    .min(2, "La descripción del gasto es obligatoria.")
    .max(200)
    .optional(),
  amount: z.coerce
    .number()
    .positive("El monto del gasto debe ser mayor a 0.")
    .optional(),
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).optional(),
  notes: optionalText(500),
});

export const listExpensesSchema = paginationSchema
  .omit({ status: true })
  .extend({
    from: z.string().regex(isoDateRegex).optional(),
    to: z.string().regex(isoDateRegex).optional(),
    category: z.enum([...EXPENSE_CATEGORIES, "all"]).default("all"),
    type: z.enum([...EXPENSE_TYPES, "all"]).default("all"),
  })
  .refine((d) => !d.from || !d.to || d.from <= d.to, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

export type CreateExpenseDto = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseDto = z.infer<typeof updateExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesSchema>;
