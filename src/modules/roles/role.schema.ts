import { z } from "zod";
import { PERMISSION_KEYS } from "../../core/permissions/permissions.catalog.js";
import { optionalText } from "../../shared/schemas/common.schema.js";

export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del rol debe tener al menos 2 caracteres.")
    .max(100),
  description: optionalText(255),
  permissions: z.array(z.enum(PERMISSION_KEYS)).default([]),
});

export const updateRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del rol debe tener al menos 2 caracteres.")
    .max(100)
    .optional(),
  description: optionalText(255),
});

export const updateRolePermissionsSchema = z.object({
  permissions: z.array(z.enum(PERMISSION_KEYS)),
});

export type CreateRoleDto = z.infer<typeof createRoleSchema>;
export type UpdateRoleDto = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsDto = z.infer<
  typeof updateRolePermissionsSchema
>;
