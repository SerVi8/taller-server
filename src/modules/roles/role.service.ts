import { literal, Op } from "sequelize";
import { sequelize } from "../../config/database.js";
import {
  PERMISSION_KEYS,
  PERMISSIONS_CATALOG,
  type PermissionKey,
} from "../../core/permissions/permissions.catalog.js";
import { Role, RolePermission, User } from "../../database/models/index.js";
import { omitUndefined } from "../../shared/utils/omitUndefined.js";
import { roleErrors } from "./role.errors.js";
import type {
  CreateRoleDto,
  UpdateRoleDto,
  UpdateRolePermissionsDto,
} from "./role.schema.js";

function slugifyRoleKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 45);
}

export const getCatalog = () => ({
  permissions: PERMISSIONS_CATALOG,
});

export const list = async () => {
  const roles = await Role.findAll({
    attributes: {
      include: [
        [
          literal(`(
            SELECT COUNT(*)::int
            FROM users u
            WHERE u.role = "Role"."key"
          )`),
          "usersCount",
        ],
      ],
    },
    include: [{ association: "permissionRows" }],
    order: [
      ["isSystem", "DESC"],
      ["id", "ASC"],
    ],
  });

  const validSet = new Set<string>(PERMISSION_KEYS);

  return roles.map((role) => {
    const raw = role.get({ plain: true }) as unknown as {
      id: number;
      key: string;
      name: string;
      description: string | null;
      isSystem: boolean;
      usersCount?: number;
      permissionRows?: Array<{ permissionKey: string }>;
      createdAt: Date;
      updatedAt: Date;
    };

    const permissions: PermissionKey[] =
      raw.key === "admin"
        ? [...PERMISSION_KEYS]
        : (raw.permissionRows ?? [])
            .map((r) => r.permissionKey)
            .filter((k): k is PermissionKey => validSet.has(k));

    return {
      id: raw.id,
      key: raw.key,
      name: raw.name,
      description: raw.description,
      isSystem: raw.isSystem,
      usersCount: Number(raw.usersCount ?? 0),
      permissions,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  });
};

export const getById = async (id: number) => {
  const all = await list();
  const found = all.find((r) => r.id === id);
  if (!found) throw roleErrors.notFound();
  return found;
};

export const create = async (data: CreateRoleDto) => {
  const key = slugifyRoleKey(data.name);
  if (!key) {
    throw roleErrors.duplicateKeyOrName();
  }

  const existing = await Role.findOne({
    where: {
      [Op.or]: [{ key }, { name: { [Op.iLike]: data.name.trim() } }],
    },
  });
  if (existing) {
    throw roleErrors.duplicateKeyOrName();
  }

  const uniquePermissions = Array.from(new Set(data.permissions));

  const created = await sequelize.transaction(async (transaction) => {
    const role = await Role.create(
      {
        key,
        name: data.name.trim(),
        description: data.description ?? null,
        isSystem: false,
      },
      { transaction },
    );

    if (uniquePermissions.length > 0) {
      await RolePermission.bulkCreate(
        uniquePermissions.map((permissionKey) => ({
          roleId: role.id,
          permissionKey,
        })),
        { transaction },
      );
    }

    return role;
  });

  return getById(created.id);
};

export const update = async (id: number, data: UpdateRoleDto) => {
  const role = await Role.findByPk(id);
  if (!role) throw roleErrors.notFound();

  if (data.name && data.name.trim().toLowerCase() !== role.name.toLowerCase()) {
    const duplicate = await Role.findOne({
      where: {
        name: { [Op.iLike]: data.name.trim() },
        id: { [Op.ne]: id },
      },
    });
    if (duplicate) throw roleErrors.duplicateKeyOrName();
  }

  await role.update(omitUndefined(data));
  return getById(id);
};

export const updatePermissions = async (
  id: number,
  data: UpdateRolePermissionsDto,
) => {
  const role = await Role.findByPk(id);
  if (!role) throw roleErrors.notFound();

  if (role.key === "admin") {
    throw roleErrors.cannotModifyAdminPermissions();
  }

  const uniquePermissions = Array.from(new Set(data.permissions));

  await sequelize.transaction(async (transaction) => {
    await RolePermission.destroy({
      where: { roleId: role.id },
      transaction,
    });

    if (uniquePermissions.length > 0) {
      await RolePermission.bulkCreate(
        uniquePermissions.map((permissionKey) => ({
          roleId: role.id,
          permissionKey,
        })),
        { transaction },
      );
    }
  });

  return getById(id);
};

export const remove = async (id: number) => {
  const role = await Role.findByPk(id);
  if (!role) throw roleErrors.notFound();

  if (role.isSystem || role.key === "admin") {
    throw roleErrors.cannotDeleteSystemRole();
  }

  const assignedUsers = await User.count({ where: { role: role.key } });
  if (assignedUsers > 0) {
    throw roleErrors.roleHasAssignedUsers(assignedUsers);
  }

  await role.destroy();
};
