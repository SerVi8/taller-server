import bcrypt from "bcryptjs";
import { User } from "../models/user.model.js";
import { Transaction } from "sequelize";

const USERS_DATA = [
  {
    name: "Mecacnico1",
    email: "mecanico@lubrillantas.com",
    passwordHash: await bcrypt.hash("Admin1234", 12),
  },
];

export const seedUsers = async (transaction?: Transaction): Promise<User[]> => {
  const existingCount = await User.count({
    ...(transaction && { transaction }),
  });
  if (existingCount > 0) {
    console.log("¡Productos ya existen, omitiendo seeder.!");
    return User.findAll({
      order: [["id", "ASC"]],
      ...(transaction && { transaction }),
    });
  }
  const created = await User.bulkCreate(
    USERS_DATA.map((s) => ({ ...s, active: true, role: "mecanico" })),
    transaction && { transaction },
  );

  console.log(`✅ ${created.length} usuario creados.`);
  return created;
};
