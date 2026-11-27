import { ApiError } from "../../core/errors/ApiError.js";

export const vehicleErrors = {
  notFound: () =>
    new ApiError(
      404,
      "VEHICLE_NOT_FOUND",
      "No se encontró ningún vehículo con esa placa o identificador.",
    ),
};
