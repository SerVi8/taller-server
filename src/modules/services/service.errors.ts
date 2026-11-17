import { UniqueConstraintError } from "sequelize";
import { ApiError } from "../../core/errors/ApiError.js";
import { serviceMessages } from "./service.messages.js";

const serviceErrorCodes = {
  notFound: "SERVICE_NOT_FOUND",
  duplicateName: "SERVICE_NAME_ALREADY_EXISTS",
} as const;

export const serviceErrors = {
  notFound: () =>
    new ApiError(404, serviceErrorCodes.notFound, serviceMessages.notFound),

  duplicateName: () =>
    new ApiError(
      409,
      serviceErrorCodes.duplicateName,
      serviceMessages.duplicateName,
    ),
};

export function mapServicePersistenceError(error: unknown): unknown {
  if (!(error instanceof UniqueConstraintError)) return error;

  const conflict = error.errors[0];
  if (conflict?.path === "name") return serviceErrors.duplicateName();

  return error;
}
