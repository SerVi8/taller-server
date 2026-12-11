import { describe, expect, it } from "vitest";

import {
  createClientSchema,
  updateClientSchema,
} from "../src/modules/clients/client.schema.js";
import {
  createUserSchema,
  listUsersSchema,
  updatePasswordSchema,
} from "../src/modules/user/user.schema.js";
import {
  listVehiclesSchema,
  vehicleParamSchema,
} from "../src/modules/vehicles/vehicle.schema.js";
import {
  buildMeta,
  paginationSchema,
} from "../src/shared/schemas/common.schema.js";

describe("Módulos de Usuarios, Clientes y Padrón Vehicular", () => {
  describe("Esquemas de gestión de usuarios (user.schema)", () => {
    it("normaliza correo a minúsculas y asigna rol mecanico por defecto", () => {
      const parsed = createUserSchema.parse({
        name: "  Pedro Mamani  ",
        email: "  PEDRO.MAMANI@Lubrillantas.bo ",
        password: "password123",
      });
      expect(parsed.name).toBe("Pedro Mamani");
      expect(parsed.email).toBe("pedro.mamani@lubrillantas.bo");
      expect(parsed.role).toBe("mecanico");
    });

    it("rechaza contraseñas menores a 6 caracteres al crear o cambiar clave", () => {
      expect(
        createUserSchema.safeParse({
          name: "Pedro",
          email: "pedro@test.com",
          password: "12345",
        }).success,
      ).toBe(false);

      expect(updatePasswordSchema.safeParse({ password: "abc" }).success).toBe(
        false,
      );
    });

    it("aplica filtros de listado de usuarios con rol all por defecto", () => {
      const parsed = listUsersSchema.parse({ page: "2", limit: "15" });
      expect(parsed.page).toBe(2);
      expect(parsed.limit).toBe(15);
      expect(parsed.role).toBe("all");
    });
  });

  describe("Registro conjunto de clientes y vehículos (client.schema)", () => {
    it("acepta cliente con múltiples vehículos y convierte email vacío en null", () => {
      const parsed = createClientSchema.parse({
        name: "  Transportes Chuquisaca SRL ",
        phone: " 72812345 ",
        email: "",
        vehicles: [
          {
            plate: " 4521-TKR ",
            model: "Fiat Strada Working",
            year: 2022,
            color: "Blanco",
          },
          {
            plate: "3190-ABC",
            model: "Toyota Hilux",
            year: 2024,
            color: "",
          },
        ],
      });

      expect(parsed.name).toBe("Transportes Chuquisaca SRL");
      expect(parsed.phone).toBe("72812345");
      expect(parsed.email).toBeNull();
      expect(parsed.vehicles).toHaveLength(2);
      expect(parsed.vehicles[0]?.plate).toBe("4521-TKR");
      expect(parsed.vehicles[1]?.color).toBeNull();
    });

    it("rechaza vehículos sin placa o con año fuera de rango histórico", () => {
      const noPlate = createClientSchema.safeParse({
        name: "Juan Pérez",
        phone: "71122334",
        vehicles: [{ plate: "   ", model: "Suzuki Swift" }],
      });
      expect(noPlate.success).toBe(false);

      const futureYear = createClientSchema.safeParse({
        name: "Juan Pérez",
        phone: "71122334",
        vehicles: [{ plate: "1234-XYZ", year: 2100 }],
      });
      expect(futureYear.success).toBe(false);
    });

    it("permite actualización parcial conservando identificadores de vehículos existentes", () => {
      const parsed = updateClientSchema.parse({
        phone: "70099887",
        vehicles: [{ id: 14, plate: "4521-TKR", model: "Fiat Strada 1.4" }],
      });
      expect(parsed.vehicles?.[0]?.id).toBe(14);
    });
  });

  describe("Padrón vehicular y paginación compartida (vehicle.schema / common.schema)", () => {
    it("valida consulta del padrón filtrada por clientId y búsqueda q", () => {
      const query = listVehiclesSchema.parse({
        page: "1",
        limit: "20",
        clientId: "8",
        q: "4521-TKR",
      });
      expect(query.clientId).toBe(8);
      expect(query.q).toBe("4521-TKR");
    });

    it("valida parámetro idOrPlate para consulta de ficha clínica vehicular", () => {
      expect(vehicleParamSchema.parse({ idOrPlate: " 4521-TKR " }).idOrPlate).toBe(
        "4521-TKR",
      );
      expect(vehicleParamSchema.safeParse({ idOrPlate: "   " }).success).toBe(
        false,
      );
    });

    it("calcula metadatos de paginación exactos y rechaza límites mayores a 100", () => {
      expect(buildMeta(0, 1, 20)).toEqual({
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(buildMeta(45, 2, 20)).toEqual({
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
      });
      expect(paginationSchema.safeParse({ limit: 500 }).success).toBe(false);
    });
  });
});
