import { z } from "zod";
import { paginationSchema } from "../../shared/schemas/common.schema.js";

export const listVehiclesSchema = paginationSchema.extend({
  clientId: z.coerce.number().int().positive().optional(),
});

export const vehicleParamSchema = z.object({
  idOrPlate: z.string().trim().min(1, "La placa o ID del vehículo es obligatorio."),
});

export type ListVehiclesQuery = z.infer<typeof listVehiclesSchema>;
