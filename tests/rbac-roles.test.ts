import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { errorHandler } from "../src/core/middleware/error.middleware.js";
import {
  hasUserPermission,
  requirePermission,
} from "../src/core/middleware/permission.middleware.js";
import {
  DEFAULT_ROLE_DEFINITIONS,
  getFallbackPermissionsForRole,
  PERMISSION_KEYS,
  PERMISSIONS_CATALOG,
  type PermissionKey,
} from "../src/core/permissions/permissions.catalog.js";
import {
  createRoleSchema,
  updateRolePermissionsSchema,
} from "../src/modules/roles/role.schema.js";

describe("Módulo de Roles y Control de Acceso Granular (RBAC - 16 Permisos)", () => {
  describe("Catálogo central de permisos (permissions.catalog)", () => {
    it("define exactamente los 16 permisos granulares del sistema", () => {
      expect(PERMISSION_KEYS).toHaveLength(16);
      expect(PERMISSIONS_CATALOG).toHaveLength(16);
      const catalogKeys = PERMISSIONS_CATALOG.map((p) => p.key);
      expect(catalogKeys).toEqual([...PERMISSION_KEYS]);
    });

    it("configura los 3 roles predeterminados del taller con sus alcances exactos", () => {
      const admin = DEFAULT_ROLE_DEFINITIONS.find((r) => r.key === "admin");
      const recep = DEFAULT_ROLE_DEFINITIONS.find(
        (r) => r.key === "recepcionista",
      );
      const mec = DEFAULT_ROLE_DEFINITIONS.find((r) => r.key === "mecanico");

      expect(admin?.isSystem).toBe(true);
      expect(admin?.permissions).toHaveLength(16);

      expect(recep?.permissions).toHaveLength(10);
      expect(recep?.permissions).toContain("orders.discount");
      expect(recep?.permissions).not.toContain("reports.income");
      expect(recep?.permissions).not.toContain("users.manage");

      expect(mec?.isSystem).toBe(true);
      expect(mec?.permissions).toHaveLength(6);
      expect(mec?.permissions).not.toContain("inventory.view_costs");
      expect(mec?.permissions).not.toContain("expenses.manage");
    });

    it("provee permisos mínimos de solo lectura para roles personalizados desconocidos", () => {
      expect(getFallbackPermissionsForRole("ayudante_temporal")).toEqual([
        "orders.view",
        "clients.view",
      ]);
      expect(getFallbackPermissionsForRole("admin")).toHaveLength(16);
    });
  });

  describe("Verificación de permisos (hasUserPermission y requirePermission)", () => {
    const mechanicUser = {
      id: 10,
      name: "juan_mec",
      email: "juan@lubrillantas.bo",
      role: "mecanico",
      roleName: "Mecánico",
      permissions: [
        "orders.view",
        "orders.manage",
        "clients.view",
        "inventory.view",
      ] as PermissionKey[],
    };

    const adminUser = {
      id: 1,
      name: "sergio_admin",
      email: "admin@lubrillantas.bo",
      role: "admin",
      roleName: "Administrador",
      permissions: [] as PermissionKey[],
    };

    it("concede acceso total al rol admin incluso si el arreglo permissions está vacío", () => {
      for (const key of PERMISSION_KEYS) {
        expect(hasUserPermission(adminUser, key)).toBe(true);
      }
    });

    it("restringe acciones financieras y de seguridad al rol mecánico", () => {
      expect(hasUserPermission(mechanicUser, "orders.manage")).toBe(true);
      expect(hasUserPermission(mechanicUser, "orders.discount")).toBe(false);
      expect(hasUserPermission(mechanicUser, "orders.cancel")).toBe(false);
      expect(hasUserPermission(mechanicUser, "expenses.manage")).toBe(false);
      expect(hasUserPermission(mechanicUser, "reports.income")).toBe(false);
      expect(hasUserPermission(mechanicUser, "users.manage")).toBe(false);
      expect(hasUserPermission(undefined, "orders.view")).toBe(false);
    });

    it("responde 403 FORBIDDEN en middleware cuando falta un permiso requerido", async () => {
      const testApp = express();
      testApp.use((req, _res, next) => {
        req.user = mechanicUser;
        next();
      });
      testApp.get(
        "/reports/income",
        requirePermission("reports.income"),
        (_req, res) => res.status(200).json({ ok: true }),
      );
      testApp.get(
        "/orders",
        requirePermission("orders.view", "orders.manage"),
        (_req, res) => res.status(200).json({ ok: true }),
      );
      testApp.use(errorHandler);

      const denied = await request(testApp).get("/reports/income");
      expect(denied.status).toBe(403);

      const allowed = await request(testApp).get("/orders");
      expect(allowed.status).toBe(200);
    });
  });

  describe("Validación de esquemas de roles (role.schema)", () => {
    it("acepta creación de un rol nuevo con subconjunto válido de permisos", () => {
      const parsed = createRoleSchema.parse({
        name: "  Jefe de Almacén  ",
        description: "Encargado de compras y kardex",
        permissions: [
          "inventory.view",
          "inventory.view_costs",
          "inventory.manage_products",
          "inventory.register_entries",
        ],
      });
      expect(parsed.name).toBe("Jefe de Almacén");
      expect(parsed.permissions).toHaveLength(4);
    });

    it("rechaza claves de permiso inexistentes fuera del catálogo oficial", () => {
      const res = updateRolePermissionsSchema.safeParse({
        permissions: ["inventory.view", "permiso.inventado"],
      });
      expect(res.success).toBe(false);
    });

    it("rechaza nombres de rol con menos de 2 caracteres", () => {
      const res = createRoleSchema.safeParse({ name: "A" });
      expect(res.success).toBe(false);
    });
  });
});
