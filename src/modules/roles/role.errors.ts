import { ApiError } from "../../core/errors/ApiError.js";

export const roleErrors = {
  notFound: () =>
    new ApiError(404, "ROLE_NOT_FOUND", "El rol solicitado no existe."),
  duplicateKeyOrName: () =>
    new ApiError(
      409,
      "ROLE_ALREADY_EXISTS",
      "Ya existe un rol con ese nombre o identificador.",
    ),
  cannotModifyAdminPermissions: () =>
    new ApiError(
      409,
      "ADMIN_ROLE_PROTECTED",
      "El rol Administrador conserva todos los permisos por seguridad del sistema.",
    ),
  cannotDeleteSystemRole: () =>
    new ApiError(
      409,
      "SYSTEM_ROLE_PROTECTED",
      "No se puede eliminar un rol base del sistema.",
    ),
  roleHasAssignedUsers: (count: number) =>
    new ApiError(
      409,
      "ROLE_IN_USE",
      `No se puede eliminar este rol porque tiene ${count} usuario(s) asignado(s).`,
    ),
};
