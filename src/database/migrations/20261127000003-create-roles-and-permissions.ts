import { DataTypes } from "sequelize";
import { DEFAULT_ROLE_DEFINITIONS } from "../../core/permissions/permissions.catalog.js";
import { foreignKey, idColumn, timestamps } from "../helpers/columns.js";
import type { Migration } from "../migrator.js";

export const up: Migration = async ({ context: qi }) => {
  await qi.createTable("roles", {
    id: idColumn,
    key: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    is_system: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    ...timestamps,
  });

  await qi.createTable("role_permissions", {
    id: idColumn,
    role_id: foreignKey("roles", { onDelete: "CASCADE" }),
    permission_key: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
  });

  await qi.sequelize.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS "role_permissions_role_id_permission_key"
      ON "role_permissions" ("role_id", "permission_key")
  `);

  // Poblar roles base y sus permisos por defecto
  for (const def of DEFAULT_ROLE_DEFINITIONS) {
    await qi.sequelize.query(
      `
        INSERT INTO roles (key, name, description, is_system, created_at, updated_at)
        VALUES (:key, :name, :description, :isSystem, NOW(), NOW())
        ON CONFLICT (key) DO NOTHING
      `,
      {
        replacements: {
          key: def.key,
          name: def.name,
          description: def.description,
          isSystem: def.isSystem,
        },
      },
    );

    for (const permKey of def.permissions) {
      await qi.sequelize.query(
        `
          INSERT INTO role_permissions (role_id, permission_key)
          SELECT id, :permKey FROM roles WHERE key = :roleKey
          ON CONFLICT (role_id, permission_key) DO NOTHING
        `,
        {
          replacements: {
            roleKey: def.key,
            permKey: permKey,
          },
        },
      );
    }
  }

  // Asegurar que cualquier rol presente en users exista también en roles antes de crear FK
  await qi.sequelize.query(`
    INSERT INTO roles (key, name, description, is_system, created_at, updated_at)
    SELECT DISTINCT u.role::text, INITCAP(u.role::text), NULL, false, NOW(), NOW()
    FROM users u
    WHERE NOT EXISTS (SELECT 1 FROM roles r WHERE r.key = u.role::text)
  `);

  // Convertir columna users.role de ENUM a VARCHAR(50) con llave foránea a roles(key)
  await qi.sequelize.query(`
    ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50) USING role::text;
    ALTER TABLE users ALTER COLUMN role SET DEFAULT 'mecanico';
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_role_fkey'
      ) THEN
        ALTER TABLE users ADD CONSTRAINT users_role_fkey
          FOREIGN KEY (role) REFERENCES roles(key)
          ON UPDATE CASCADE ON DELETE RESTRICT;
      END IF;
    END $$;
    DROP TYPE IF EXISTS "enum_users_role";
  `);
};

export const down: Migration = async ({ context: qi }) => {
  await qi.sequelize.query(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_fkey;
  `);
  await qi.dropTable("role_permissions");
  await qi.dropTable("roles");
};
