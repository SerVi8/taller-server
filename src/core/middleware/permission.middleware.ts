import type { RequestHandler } from "express";
import type { PermissionKey } from "../permissions/permissions.catalog.js";
import { ApiError } from "../errors/ApiError.js";
import { errorCodes } from "../errors/error-codes.js";
import { coreErrorMessages } from "../errors/error-messages.js";

export const hasUserPermission = (
  user: Express.Request["user"],
  permission: PermissionKey,
): boolean => {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.permissions.includes(permission);
};

export const requirePermission = (
  ...permissions: PermissionKey[]
): RequestHandler => {
  return (req, _res, next) => {
    if (!req.user) {
      next(
        new ApiError(
          401,
          errorCodes.unauthenticated,
          coreErrorMessages.unauthenticated,
        ),
      );
      return;
    }

    if (req.user.role === "admin") {
      next();
      return;
    }

    const allowed = permissions.every((perm) =>
      req.user!.permissions.includes(perm),
    );
    if (!allowed) {
      next(
        new ApiError(
          403,
          errorCodes.forbidden,
          "No cuentas con los permisos necesarios para realizar esta acción.",
        ),
      );
      return;
    }

    next();
  };
};
