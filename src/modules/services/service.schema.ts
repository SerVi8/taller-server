import { z } from "zod";
import { paginationSchema } from "../../shared/schemas/common.schema.js";
import { serviceMessages } from "./service.messages.js";

const descriptionSchema = z
  .string()
  .trim()
  .max(500)
  .transform((val) => (val === "" ? null : val))
  .nullable();

export const createServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, serviceMessages.validation.nameRequired)
    .max(150),
  description: descriptionSchema.optional(),
  defaultPrice: z.coerce
    .number()
    .min(0, serviceMessages.validation.invalidPrice)
    .default(0),
  active: z.boolean().optional(),
});

export const updateServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, serviceMessages.validation.nameRequired)
    .max(150)
    .optional(),
  description: descriptionSchema.optional(),
  defaultPrice: z.coerce
    .number()
    .min(0, serviceMessages.validation.invalidPrice)
    .optional(),
  active: z.boolean().optional(),
});

export const listServicesSchema = paginationSchema;

export type CreateServiceDto = z.infer<typeof createServiceSchema>;
export type UpdateServiceDto = z.infer<typeof updateServiceSchema>;
export type ListServicesQuery = z.infer<typeof listServicesSchema>;
