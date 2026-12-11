import type { Transaction } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Product } from "../src/database/models/product.model.js";
import { StockMovement } from "../src/database/models/stock-movement.model.js";
import {
  createEntrySchema,
  createProductSchema,
  listMovementsSchema,
  listProductsSchema,
} from "../src/modules/inventory/product.schema.js";
import { moveStock } from "../src/modules/inventory/stock.service.js";

describe("Módulo de Productos, Inventario y Kardex Transaccional", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Esquemas de catálogo de productos y compras (product.schema)", () => {
    it("acepta alta de producto con SKU, unidad, stock mínimo y stock inicial", () => {
      const parsed = createProductSchema.parse({
        sku: "  ACE-10W40-SHELL  ",
        name: "Aceite Shell Helix HX7 10W-40",
        unit: "Litro",
        costPrice: 52,
        salePrice: 70,
        minStock: 10,
        initialStock: 24,
      });
      expect(parsed.sku).toBe("ACE-10W40-SHELL");
      expect(parsed.initialStock).toBe(24);
    });

    it("transforma correctamente el filtro booleano lowStock en consultas", () => {
      expect(listProductsSchema.parse({ lowStock: "true" }).lowStock).toBe(true);
      expect(listProductsSchema.parse({ lowStock: "false" }).lowStock).toBe(
        false,
      );
    });

    it("rechaza ingresos de compra con productos duplicados en distintas líneas", () => {
      const dup = createEntrySchema.safeParse({
        notes: "Factura #998",
        items: [
          { productId: 4, quantity: 6, unitCost: 48 },
          { productId: 4, quantity: 2, unitCost: 48 },
        ],
      });
      expect(dup.success).toBe(false);
    });

    it("rechaza ingresos vacíos, cantidades <= 0 o costos negativos", () => {
      expect(createEntrySchema.safeParse({ items: [] }).success).toBe(false);
      expect(
        createEntrySchema.safeParse({
          items: [{ productId: 1, quantity: 0, unitCost: 30 }],
        }).success,
      ).toBe(false);
      expect(
        createEntrySchema.safeParse({
          items: [{ productId: 1, quantity: 5, unitCost: -10 }],
        }).success,
      ).toBe(false);
    });

    it("valida filtros del kardex por motivo e impide rangos de fecha invertidos", () => {
      const ok = listMovementsSchema.parse({
        reason: "work_order",
        from: "2026-10-01",
        to: "2026-10-31",
      });
      expect(ok.reason).toBe("work_order");

      const badRange = listMovementsSchema.safeParse({
        from: "2026-11-15",
        to: "2026-11-01",
      });
      expect(badRange.success).toBe(false);
    });
  });

  describe("Transacciones atómicas y prevención de saldos negativos (moveStock)", () => {
    const fakeTx = {
      LOCK: { UPDATE: "UPDATE" },
    } as unknown as Transaction;

    it("incrementa existencias por compra bajo bloqueo de fila y registra movimiento en kardex", async () => {
      const updateSpy = vi.fn().mockResolvedValue(undefined);
      const fakeProduct = {
        id: 7,
        sku: "FIL-TOY-01",
        name: "Filtro de aceite Toyota",
        stock: 5,
        update: updateSpy,
      } as unknown as Product;

      const findSpy = vi
        .spyOn(Product, "findByPk")
        .mockResolvedValue(fakeProduct);
      const createMovSpy = vi
        .spyOn(StockMovement, "create")
        .mockResolvedValue({} as StockMovement);

      await moveStock({
        productId: 7,
        quantity: 12,
        reason: "purchase",
        unitCost: "28.50",
        notes: "Compra distribuidora Sucre",
        transaction: fakeTx,
      });

      expect(findSpy).toHaveBeenCalledWith(7, {
        transaction: fakeTx,
        lock: "UPDATE",
      });
      expect(createMovSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 7,
          quantity: "12",
          reason: "purchase",
          unitCost: "28.50",
        }),
        { transaction: fakeTx },
      );
      expect(updateSpy).toHaveBeenCalledWith(
        { stock: 17 },
        { transaction: fakeTx },
      );
    });

    it("descuenta existencias al asignar repuestos a una orden de trabajo", async () => {
      const updateSpy = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(Product, "findByPk").mockResolvedValue({
        id: 3,
        sku: "PAST-FR-02",
        name: "Juego de pastillas de freno",
        stock: 10,
        update: updateSpy,
      } as unknown as Product);
      const createMovSpy = vi
        .spyOn(StockMovement, "create")
        .mockResolvedValue({} as StockMovement);

      await moveStock({
        productId: 3,
        quantity: -4,
        reason: "work_order",
        workOrderId: 102,
        notes: "Orden OT-000102",
        transaction: fakeTx,
      });

      expect(createMovSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 3,
          quantity: "-4",
          reason: "work_order",
          workOrderId: 102,
        }),
        { transaction: fakeTx },
      );
      expect(updateSpy).toHaveBeenCalledWith(
        { stock: 6 },
        { transaction: fakeTx },
      );
    });

    it("aborta operación y evita saldo negativo cuando el stock es insuficiente", async () => {
      const updateSpy = vi.fn();
      vi.spyOn(Product, "findByPk").mockResolvedValue({
        id: 9,
        sku: "BAT-75A",
        name: "Batería 75Ah Libre Mantenimiento",
        stock: 2,
        unit: "Unidad",
        update: updateSpy,
      } as unknown as Product);
      const createMovSpy = vi.spyOn(StockMovement, "create");

      await expect(
        moveStock({
          productId: 9,
          quantity: -5,
          reason: "work_order",
          workOrderId: 105,
          transaction: fakeTx,
        }),
      ).rejects.toThrow();

      expect(createMovSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it("lanza error 404 controlado cuando el producto solicitado no existe", async () => {
      vi.spyOn(Product, "findByPk").mockResolvedValue(null);

      await expect(
        moveStock({
          productId: 9999,
          quantity: 5,
          reason: "purchase",
          transaction: fakeTx,
        }),
      ).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});
