import { Op, QueryTypes, type WhereOptions } from "sequelize";
import { sequelize } from "../../config/database.js";
import { Expense } from "../../database/models/index.js";
import { buildMeta } from "../../shared/schemas/common.schema.js";
import { omitUndefined } from "../../shared/utils/omitUndefined.js";
import { expenseErrors } from "./expense.errors.js";
import type {
  CreateExpenseDto,
  ListExpensesQuery,
  UpdateExpenseDto,
} from "./expense.schema.js";

interface ExpenseSummaryRow {
  totalCount: number;
  totalAmount: number;
  fixedAmount: number;
  variableAmount: number;
}

interface ExpenseCategoryRow {
  category: string;
  count: number;
  amount: number;
}

export const list = async ({
  page,
  limit,
  q,
  from,
  to,
  category,
  type,
}: ListExpensesQuery) => {
  const where: WhereOptions = {};
  const sqlConds: string[] = ["1=1"];
  const replacements: Record<string, unknown> = {};

  if (from || to) {
    Object.assign(where, {
      expenseDate: {
        ...(from && { [Op.gte]: from }),
        ...(to && { [Op.lte]: to }),
      },
    });
    if (from) {
      sqlConds.push("expense_date >= :from");
      replacements.from = from;
    }
    if (to) {
      sqlConds.push("expense_date <= :to");
      replacements.to = to;
    }
  }

  if (category !== "all") {
    Object.assign(where, { category });
    sqlConds.push("category = :category");
    replacements.category = category;
  }

  if (type !== "all") {
    Object.assign(where, { type });
    sqlConds.push("type = :type");
    replacements.type = type;
  }

  if (q) {
    const like = { [Op.iLike]: `%${q}%` };
    Object.assign(where, {
      [Op.or]: [{ description: like }, { notes: like }],
    });
    sqlConds.push("(description ILIKE :qLike OR COALESCE(notes, '') ILIKE :qLike)");
    replacements.qLike = `%${q}%`;
  }

  const sqlWhere = sqlConds.join(" AND ");

  const [listResult, summaryRows, byCategory] = await Promise.all([
    Expense.findAndCountAll({
      where,
      include: [
        {
          association: "registeredBy",
          attributes: ["id", "name"],
        },
      ],
      order: [
        ["expenseDate", "DESC"],
        ["id", "DESC"],
      ],
      limit,
      offset: (page - 1) * limit,
    }),
    sequelize.query<ExpenseSummaryRow>(
      `
        SELECT
          COUNT(*)::int AS "totalCount",
          COALESCE(SUM(amount), 0)::float AS "totalAmount",
          COALESCE(SUM(amount) FILTER (WHERE type = 'fixed'), 0)::float AS "fixedAmount",
          COALESCE(SUM(amount) FILTER (WHERE type = 'variable'), 0)::float AS "variableAmount"
        FROM expenses
        WHERE ${sqlWhere}
      `,
      { replacements, type: QueryTypes.SELECT },
    ),
    sequelize.query<ExpenseCategoryRow>(
      `
        SELECT
          category,
          COUNT(*)::int AS count,
          COALESCE(SUM(amount), 0)::float AS amount
        FROM expenses
        WHERE ${sqlWhere}
        GROUP BY category
        ORDER BY amount DESC
      `,
      { replacements, type: QueryTypes.SELECT },
    ),
  ]);

  const summary = summaryRows[0] ?? {
    totalCount: 0,
    totalAmount: 0,
    fixedAmount: 0,
    variableAmount: 0,
  };

  return {
    data: listResult.rows,
    meta: buildMeta(listResult.count, page, limit),
    summary: {
      ...summary,
      byCategory,
    },
  };
};

export const getById = async (id: number) => {
  const expense = await Expense.findByPk(id, {
    include: [
      {
        association: "registeredBy",
        attributes: ["id", "name"],
      },
    ],
  });
  if (!expense) throw expenseErrors.notFound();
  return expense;
};

export const create = async (data: CreateExpenseDto, userId?: number) => {
  const created = await Expense.create({
    expenseDate: data.expenseDate,
    category: data.category,
    type: data.type,
    description: data.description,
    amount: data.amount,
    paymentMethod: data.paymentMethod,
    notes: data.notes ?? null,
    userId: userId ?? null,
  });

  return getById(created.id);
};

export const update = async (id: number, data: UpdateExpenseDto) => {
  const expense = await Expense.findByPk(id);
  if (!expense) throw expenseErrors.notFound();

  await expense.update(omitUndefined(data));
  return getById(id);
};

export const remove = async (id: number) => {
  const expense = await Expense.findByPk(id);
  if (!expense) throw expenseErrors.notFound();

  await expense.destroy();
};
