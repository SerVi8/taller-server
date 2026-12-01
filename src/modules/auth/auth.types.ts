import type { PermissionKey } from "../../core/permissions/permissions.catalog.js";
import type { UserRole } from "../../database/models/user.model.js";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  roleName: string;
  permissions: PermissionKey[];
}

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
}
