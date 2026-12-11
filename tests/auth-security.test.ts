import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { requireAuth } from "../src/core/middleware/auth.middleware.js";
import { errorHandler } from "../src/core/middleware/error.middleware.js";
import { PERMISSION_KEYS } from "../src/core/permissions/permissions.catalog.js";
import { Role, User } from "../src/database/models/index.js";
import { loginSchema } from "../src/modules/auth/auth.schema.js";
import * as authService from "../src/modules/auth/auth.service.js";

describe("Módulo de Autenticación, Cifrado y Seguridad HTTP", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Validación de credenciales (loginSchema)", () => {
    it("acepta credenciales válidas y recorta espacios en username", () => {
      const parsed = loginSchema.parse({
        username: "  admin  ",
        password: "secretPassword123",
      });
      expect(parsed.username).toBe("admin");
      expect(parsed.password).toBe("secretPassword123");
    });

    it("rechaza usuario vacío o compuesto solo por espacios", () => {
      const res = loginSchema.safeParse({ username: "   ", password: "123" });
      expect(res.success).toBe(false);
    });

    it("rechaza contraseña vacía", () => {
      const res = loginSchema.safeParse({ username: "admin", password: "" });
      expect(res.success).toBe(false);
    });
  });

  describe("Cifrado bcrypt y emisión de sesión JWT (auth.service)", () => {
    it("autentica usuario administrador activo y devuelve JWT firmado con los 16 permisos", async () => {
      const passwordHash = await bcrypt.hash("Lubri2026*", 10);
      vi.spyOn(User, "findOne").mockResolvedValue({
        id: 1,
        name: "admin",
        email: "admin@lubrillantas.bo",
        passwordHash,
        role: "admin",
        active: true,
      } as unknown as User);

      const session = await authService.login("admin", "Lubri2026*");
      expect(session.token).toBeTruthy();
      expect(session.user.role).toBe("admin");
      expect(session.user.roleName).toBe("Administrador");
      expect(session.user.permissions).toHaveLength(PERMISSION_KEYS.length);

      const decoded = jwt.verify(session.token, env.JWT_SECRET) as {
        sub: string;
        role: string;
      };
      expect(decoded.sub).toBe("1");
      expect(decoded.role).toBe("admin");
    });

    it("rechaza contraseña incorrecta sin revelar existencia del usuario", async () => {
      const passwordHash = await bcrypt.hash("ClaveReal123", 10);
      vi.spyOn(User, "findOne").mockResolvedValue({
        id: 2,
        name: "mecanico1",
        email: "mec@lubrillantas.bo",
        passwordHash,
        role: "mecanico",
        active: true,
      } as unknown as User);

      await expect(
        authService.login("mecanico1", "ClaveErronea"),
      ).rejects.toMatchObject({
        statusCode: 401,
      });
    });

    it("impide inicio de sesión de cuentas desactivadas", async () => {
      const passwordHash = await bcrypt.hash("ClaveReal123", 10);
      vi.spyOn(User, "findOne").mockResolvedValue({
        id: 3,
        name: "ex_empleado",
        email: "ex@lubrillantas.bo",
        passwordHash,
        role: "mecanico",
        active: false,
      } as unknown as User);

      await expect(
        authService.login("ex_empleado", "ClaveReal123"),
      ).rejects.toMatchObject({
        statusCode: 401,
      });
    });

    it("resuelve permisos dinámicos desde la tabla roles para usuarios no administradores", async () => {
      vi.spyOn(User, "findByPk").mockResolvedValue({
        id: 5,
        name: "carlos",
        email: "carlos@lubrillantas.bo",
        role: "mecanico",
        active: true,
      } as unknown as User);

      vi.spyOn(Role, "findOne").mockResolvedValue({
        key: "mecanico",
        name: "Mecánico de Planta",
        permissionRows: [
          { permissionKey: "orders.view" },
          { permissionKey: "orders.manage" },
          { permissionKey: "inventory.view" },
        ],
      } as unknown as Role);

      const resolved = await authService.getUserById(5);
      expect(resolved).not.toBeNull();
      expect(resolved?.roleName).toBe("Mecánico de Planta");
      expect(resolved?.permissions).toEqual([
        "orders.view",
        "orders.manage",
        "inventory.view",
      ]);
    });
  });

  describe("Middleware requireAuth (Cookie HTTP-only y Bearer token)", () => {
    const buildProtectedApp = () => {
      const testApp = express();
      testApp.use(cookieParser());
      testApp.get("/protected", requireAuth, (req, res) => {
        res.status(200).json({ user: req.user });
      });
      testApp.use(errorHandler);
      return testApp;
    };

    it("bloquea con 401 peticiones sin cookie ni cabecera Authorization", async () => {
      const res = await request(buildProtectedApp()).get("/protected");
      expect(res.status).toBe(401);
    });

    it("bloquea con 401 tokens JWT adulterados o con firma inválida", async () => {
      const forged = jwt.sign({ sub: "1", role: "admin" }, "clave-falsa-123");
      const res = await request(buildProtectedApp())
        .get("/protected")
        .set("Cookie", [`access_token=${forged}`]);
      expect(res.status).toBe(401);
    });

    it("autoriza peticiones con cookie access_token válida y adjunta req.user", async () => {
      vi.spyOn(User, "findByPk").mockResolvedValue({
        id: 1,
        name: "admin",
        email: "admin@lubrillantas.bo",
        role: "admin",
        active: true,
      } as unknown as User);

      const validToken = jwt.sign(
        { sub: "1", role: "admin" },
        env.JWT_SECRET,
        { expiresIn: "1h" },
      );

      const res = await request(buildProtectedApp())
        .get("/protected")
        .set("Cookie", [`access_token=${validToken}`]);

      expect(res.status).toBe(200);
      expect(res.body.user.name).toBe("admin");
    });

    it("autoriza peticiones con cabecera Bearer token válida", async () => {
      vi.spyOn(User, "findByPk").mockResolvedValue({
        id: 1,
        name: "admin",
        email: "admin@lubrillantas.bo",
        role: "admin",
        active: true,
      } as unknown as User);

      const validToken = jwt.sign(
        { sub: "1", role: "admin" },
        env.JWT_SECRET,
        { expiresIn: "1h" },
      );

      const res = await request(buildProtectedApp())
        .get("/protected")
        .set("Authorization", `Bearer ${validToken}`);

      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe(1);
    });
  });

  describe("Cabeceras de seguridad Helmet, CORS y rutas raíz (app.ts)", () => {
    it("responde 200 en GET / con cabeceras de seguridad Helmet activas", async () => {
      const res = await request(app).get("/");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ message: "Lubrillantas API", status: "ok" });
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-dns-prefetch-control"]).toBeDefined();
      expect(res.headers["x-powered-by"]).toBeUndefined();
    });

    it("habilita credenciales CORS únicamente para el origen autorizado", async () => {
      const allowed = env.CORS_ORIGIN.split(",")[0]!.trim();
      const res = await request(app).get("/").set("Origin", allowed);
      expect(res.headers["access-control-allow-credentials"]).toBe("true");
      expect(res.headers["access-control-allow-origin"]).toBe(allowed);
    });

    it("responde 404 estandarizado ante endpoints inexistentes", async () => {
      const res = await request(app).get("/api/ruta-inexistente-xyz");
      expect(res.status).toBe(404);
    });
  });
});
