import { ApiError } from "../../core/errors/ApiError.js";

export const expenseErrors = {
  notFound: () =>
    new ApiError(404, "EXPENSE_NOT_FOUND", "El registro de gasto no existe."),
};
