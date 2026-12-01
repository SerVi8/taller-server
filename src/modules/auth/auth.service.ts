import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { env } from "../../config/env.js";
import {
  DEFAULT_ROLE_DEFINITIONS,
  getFallbackPermissionsForRole,
  PERMISSION_KEYS,
  type PermissionKey,
} from "../../core/permissions/permissions.catalog.js";
import { Role, RolePermission, User } from "../../database/models/index.js";
import type { AuthUser, AuthTokenPayload } from "./auth.types.js";
import { authErrors } from "./auth.errors.js";

export const login = async (
  name: string,
  password: string,
): Promise<{ token: string; user: AuthUser }> => {
  const user = await User.findOne({
    where: {
      name: name.trim(),
    },
  });

  if (!user || !user.active) {
    throw authErrors.invalidCredentials();
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);

  if (!passwordValid) {
    throw authErrors.invalidCredentials();
  }

  const payload: AuthTokenPayload = {
    sub: String(user.id),
    role: user.role,
  };

  const token = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });

  return {
    token,
    user: await resolveAuthUser(user),
  };
};

export const getUserById = async (userId: number): Promise<AuthUser | null> => {
  const user = await User.findByPk(userId);

  if (!user || !user.active) {
    return null;
  }

  return resolveAuthUser(user);
};

async function resolveAuthUser(user: User): Promise<AuthUser> {
  if (user.role === "admin") {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      roleName: "Administrador",
      permissions: [...PERMISSION_KEYS],
    };
  }

  try {
    const roleRecord = await Role.findOne({
      where: { key: user.role },
      include: [{ association: "permissionRows" }],
    });

    if (roleRecord) {
      const rows =
        (
          roleRecord as Role & {
            permissionRows?: RolePermission[];
          }
        ).permissionRows ?? [];

      const validSet = new Set<string>(PERMISSION_KEYS);
      const permissions = rows
        .map((r) => r.permissionKey)
        .filter((k): k is PermissionKey => validSet.has(k));

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        roleName: roleRecord.name,
        permissions,
      };
    }
  } catch {
    // Respaldo seguro si la migración de roles aún no fue ejecutada
  }

  const fallbackPreset = DEFAULT_ROLE_DEFINITIONS.find(
    (r) => r.key === user.role,
  );
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleName: fallbackPreset?.name ?? user.role,
    permissions: getFallbackPermissionsForRole(user.role),
  };
}
