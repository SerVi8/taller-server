import { describe, expect, it } from "vitest";

import { WORK_ORDER_STATUS } from "../src/database/models/work-order.model.js";
import { createServiceSchema } from "../src/modules/services/service.schema.js";
import {
  cancelOrderSchema,
  completeOrderSchema,
  createOrderSchema,
  listOrdersSchema,
} from "../src/modules/work_orders/work-order.schema.js";
import {
  ALLOWED_STATUS_TRANSITIONS,
  create as createWorkOrder,
} from "../src/modules/work_orders/work-order.service.js";

describe("Módulos de Catálogo de Servicios y Órdenes de Trabajo (8 Estados)", () => {
  describe("Catálogo de servicios estandarizados (service.schema)", () => {
    it("valida creación de servicio con precio base >= 0 y descripción opcional", () => {
      const parsed = createServiceSchema.parse({
        name: "  Cambio de aceite y filtro  ",
        description: "",
        defaultPrice: "45.50",
      });
      expect(parsed.name).toBe("Cambio de aceite y filtro");
      expect(parsed.description).toBeNull();
      expect(parsed.defaultPrice).toBe(45.5);
    });

    it("rechaza precios negativos en el catálogo de mano de obra", () => {
      expect(
        createServiceSchema.safeParse({
          name: "Alineación computarizada",
          defaultPrice: -20,
        }).success,
      ).toBe(false);
    });
  });

  describe("Validación de órdenes de trabajo (work-order.schema)", () => {
    it("acepta apertura de orden con vehículo, kilometraje, motivo, servicios e ítems", () => {
      const parsed = createOrderSchema.parse({
        vehicleId: 12,
        mileageIn: 84500,
        complaint: "  Ruido metálico al frenar y cambio de aceite  ",
        discount: 15,
        services: [
          {
            serviceId: 1,
            title: "Revisión de frenos",
            description: "Limpieza y cambio de pastillas delanteras",
            price: 80,
          },
        ],
        items: [{ productId: 3, quantity: 1, unitPrice: 160 }],
      });

      expect(parsed.status).toBe("open");
      expect(parsed.complaint).toBe(
        "Ruido metálico al frenar y cambio de aceite",
      );
      expect(parsed.services).toHaveLength(1);
      expect(parsed.items).toHaveLength(1);
    });

    it("impide registrar el mismo repuesto duplicado en dos líneas de la misma orden", () => {
      const res = createOrderSchema.safeParse({
        vehicleId: 12,
        mileageIn: 50000,
        complaint: "Mantenimiento preventivo",
        items: [
          { productId: 5, quantity: 2 },
          { productId: 5, quantity: 1 },
        ],
      });
      expect(res.success).toBe(false);
    });

    it("exige kilometraje de salida entero >= 0 al completar y motivo al cancelar", () => {
      expect(
        completeOrderSchema.safeParse({ mileageOut: -10 }).success,
      ).toBe(false);
      expect(
        completeOrderSchema.parse({ mileageOut: 84515, note: "Prueba en ruta OK" })
          .mileageOut,
      ).toBe(84515);

      expect(cancelOrderSchema.safeParse({ reason: "   " }).success).toBe(
        false,
      );
      expect(
        cancelOrderSchema.parse({ reason: "Cliente postergó reparación" })
          .reason,
      ).toBe("Cliente postergó reparación");
    });

    it("valida filtros de órdenes por estado y rango de fechas", () => {
      const ok = listOrdersSchema.parse({
        status: "in_progress",
        from: "2026-11-01",
        to: "2026-11-30",
      });
      expect(ok.status).toBe("in_progress");

      expect(
        listOrdersSchema.safeParse({
          from: "2026-12-10",
          to: "2026-12-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("Máquina de 8 estados y reglas de negocio (work-order.service)", () => {
    it("cubre los 8 estados oficiales del flujo operativo de Lubrillantas", () => {
      expect(WORK_ORDER_STATUS).toEqual([
        "open",
        "diagnosis",
        "pending_approval",
        "in_progress",
        "waiting_parts",
        "completed",
        "delivered",
        "cancelled",
      ]);
      expect(Object.keys(ALLOWED_STATUS_TRANSITIONS)).toHaveLength(8);
    });

    it("permite el flujo operativo completo desde recepción hasta entrega y bloquea estados finales", () => {
      expect(ALLOWED_STATUS_TRANSITIONS.open).toContain("diagnosis");
      expect(ALLOWED_STATUS_TRANSITIONS.diagnosis).toContain("pending_approval");
      expect(ALLOWED_STATUS_TRANSITIONS.pending_approval).toContain(
        "in_progress",
      );
      expect(ALLOWED_STATUS_TRANSITIONS.in_progress).toContain("waiting_parts");
      expect(ALLOWED_STATUS_TRANSITIONS.waiting_parts).toContain("in_progress");
      expect(ALLOWED_STATUS_TRANSITIONS.in_progress).toContain("completed");
      expect(ALLOWED_STATUS_TRANSITIONS.completed).toEqual(["delivered"]);

      // Estados terminales inmutables
      expect(ALLOWED_STATUS_TRANSITIONS.delivered).toEqual([]);
      expect(ALLOWED_STATUS_TRANSITIONS.cancelled).toEqual([]);
    });

    it("bloquea con 403 FORBIDDEN la aplicación de descuentos si el rol carece de orders.discount", async () => {
      await expect(
        createWorkOrder(
          {
            vehicleId: 1,
            status: "open",
            mileageIn: 40000,
            complaint: "Cambio de aceite",
            discount: 25,
            services: [],
            items: [],
          },
          10,
          false, // canDiscount = false (ej. rol Mecánico)
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "FORBIDDEN",
      });
    });
  });
});
