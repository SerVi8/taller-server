import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(`
    ALTER TABLE products ALTER COLUMN unit DROP NOT NULL;
  `);
};

export const down: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(`
    UPDATE products SET unit = 'unid.' WHERE unit IS NULL;
    ALTER TABLE products ALTER COLUMN unit SET NOT NULL;
  `);
};
