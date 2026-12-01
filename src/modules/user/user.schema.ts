import { z } from "zod";
import { paginationSchema } from "../../shared/schemas/common.schema.js";
import { userMessages } from "./user.messages.js";

export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, userMessages.validation.nameRequired)
    .max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email(userMessages.validation.invalidEmail)
    .max(150),
  password: z
    .string()
    .min(6, userMessages.validation.passwordMinLength)
    .max(100),
  role: z
    .string()
    .trim()
    .min(2, userMessages.validation.invalidRole)
    .max(50)
    .default("mecanico"),
  active: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, userMessages.validation.nameRequired)
    .max(100)
    .optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email(userMessages.validation.invalidEmail)
    .max(150)
    .optional(),
  role: z
    .string()
    .trim()
    .min(2, userMessages.validation.invalidRole)
    .max(50)
    .optional(),
  active: z.boolean().optional(),
});

export const updatePasswordSchema = z.object({
  password: z
    .string()
    .min(6, userMessages.validation.passwordMinLength)
    .max(100),
});

export const listUsersSchema = paginationSchema.extend({
  role: z.string().trim().default("all"),
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
export type UpdatePasswordDto = z.infer<typeof updatePasswordSchema>;
export type ListUsersQuery = z.infer<typeof listUsersSchema>;
