import { describe, expect, it } from "vitest";

import {
  createExpenseSchema,
  listExpensesSchema,
} from "../src/modules/expenses/expense.schema.js";
import {
  incomeReportQuerySchema,
  topServicesQuerySchema,
} from "../src/modules/reports/report.schema.js";

describe("Módulos de Gastos Operativos del Mes y Reportes Financieros", () => {
  describe("Control de gastos fijos y variables (expense.schema)", () => {
    it("acepta registro de gasto operativo con categoría, tipo, método de pago y coerción de monto", () => {
      const parsed = createExpenseSchema.parse({
        expenseDate: "2026-11-28",
        category: "rent",
        type: "fixed",
        description: "  Alquiler mensual galpón Av. Juana Azurduy  ",
        amount: "2500.00",
        paymentMethod: "transfer",
      });

      expect(parsed.category).toBe("rent");
      expect(parsed.type).toBe("fixed");
      expect(parsed.description).toBe(
        "Alquiler mensual galpón Av. Juana Azurduy",
      );
      expect(parsed.amount).toBe(2500);
      expect(parsed.paymentMethod).toBe("transfer");
    });

    it("asigna valores por defecto (variable / cash) cuando se omiten", () => {
      const parsed = createExpenseSchema.parse({
        expenseDate: "2026-11-29",
        category: "supplies",
        description: "Compra de desengrasante y trapos industriales",
        amount: 85,
      });
      expect(parsed.type).toBe("variable");
      expect(parsed.paymentMethod).toBe("cash");
    });

    it("rechaza montos menores o iguales a cero, fechas mal formateadas y categorías inválidas", () => {
      expect(
        createExpenseSchema.safeParse({
          expenseDate: "29/11/2026",
          category: "utilities",
          description: "Factura de energía eléctrica",
          amount: 210,
        }).success,
      ).toBe(false);

      expect(
        createExpenseSchema.safeParse({
          expenseDate: "2026-11-29",
          category: "utilities",
          description: "Factura de agua",
          amount: 0,
        }).success,
      ).toBe(false);

      expect(
        createExpenseSchema.safeParse({
          expenseDate: "2026-11-29",
          category: "categoria_inexistente",
          description: "Otro gasto",
          amount: 50,
        }).success,
      ).toBe(false);
    });

    it("valida filtros de consulta mensual de gastos y bloquea rangos invertidos", () => {
      const valid = listExpensesSchema.parse({
        from: "2026-11-01",
        to: "2026-11-30",
        type: "fixed",
      });
      expect(valid.category).toBe("all");
      expect(valid.type).toBe("fixed");

      expect(
        listExpensesSchema.safeParse({
          from: "2026-11-30",
          to: "2026-11-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("Consultas de reportes operativos y financieros (report.schema)", () => {
    it("valida parámetros del reporte de servicios más solicitados", () => {
      const parsed = topServicesQuerySchema.parse({
        from: "2026-10-01",
        to: "2026-11-30",
        limit: "10",
      });
      expect(parsed.limit).toBe(10);

      expect(
        topServicesQuerySchema.safeParse({ limit: 500 }).success,
      ).toBe(false);
    });

    it("valida agrupación temporal (day, week, month) en el reporte de ingresos y ganancias", () => {
      const byMonth = incomeReportQuerySchema.parse({
        from: "2026-08-01",
        to: "2026-12-01",
        groupBy: "month",
      });
      expect(byMonth.groupBy).toBe("month");

      const defaultGroup = incomeReportQuerySchema.parse({});
      expect(defaultGroup.groupBy).toBe("day");

      expect(
        incomeReportQuerySchema.safeParse({
          from: "2026-12-05",
          to: "2026-11-01",
        }).success,
      ).toBe(false);
    });
  });
});
