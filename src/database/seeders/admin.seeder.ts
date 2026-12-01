import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import { User } from "../models/user.model.js";

export const seedAdmin = async (): Promise<void> => {
  const adminExists = await User.findOne({
    where: {
      [Op.or]: [{ name: "Admin" }, { email: "admin@lubrillantas.com" }],
    },
  });
  if (adminExists) return;

  await User.create({
    name: "Admin",
    email: "admin@lubrillantas.com",
    passwordHash: await bcrypt.hash("Admin1234", 12),
    role: "admin",
  });

  console.log(`✅ Admin inicial creado: Admin`);
};