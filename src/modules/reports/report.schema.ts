import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const INCOME_GROUP_BY = ["day", "week", "month"] as const;
export type IncomeGroupBy = (typeof INCOME_GROUP_BY)[number];

export const topServicesQuerySchema = z
  .object({
    from: z
      .string()
      .regex(isoDateRegex, "La fecha inicial debe tener formato YYYY-MM-DD.")
      .optional(),
    to: z
      .string()
      .regex(isoDateRegex, "La fecha final debe tener formato YYYY-MM-DD.")
      .optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

export const incomeReportQuerySchema = z
  .object({
    from: z
      .string()
      .regex(isoDateRegex, "La fecha inicial debe tener formato YYYY-MM-DD.")
      .optional(),
    to: z
      .string()
      .regex(isoDateRegex, "La fecha final debe tener formato YYYY-MM-DD.")
      .optional(),
    groupBy: z.enum(INCOME_GROUP_BY).default("day"),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

export type TopServicesQuery = z.infer<typeof topServicesQuerySchema>;
export type IncomeReportQuery = z.infer<typeof incomeReportQuerySchema>;
