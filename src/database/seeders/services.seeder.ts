import type { Transaction } from "sequelize";
import { Service } from "../models/index.js";

const SERVICES_DATA = [
  {
    name: "Cambio de aceite y filtro",
    description:
      "Drenado de aceite usado, reemplazo de filtro y llenado con aceite nuevo.",
    defaultPrice: 60,
  },
  {
    name: "Cambio de pastillas de freno",
    description:
      "Limpieza de mordazas, lubricación de pines e instalación de pastillas.",
    defaultPrice: 120,
  },
  {
    name: "Diagnóstico con escáner OBD-II",
    description: "Lectura de códigos de falla y prueba de sensores en vivo.",
    defaultPrice: 100,
  },
  {
    name: "Afinado de motor básico",
    description: "Reemplazo de bujías y cambio de filtro de aire.",
    defaultPrice: 110,
  },
  {
    name: "Enllantaje y balanceo computarizado",
    description: "Montaje de neumáticos y balanceo con plomos adhesivos.",
    defaultPrice: 80,
  },
  {
    name: "Alineación 3D tren delantero",
    description: "Ajuste de convergencia, camber y caster.",
    defaultPrice: 120,
  },
  {
    name: "Cambio de refrigerante",
    description:
      "Limpieza de radiador y purga completa del circuito de refrigeración.",
    defaultPrice: 70,
  },
  {
    name: "Purgado de frenos",
    description: "Cambio de líquido de frenos DOT-4 y purga del sistema.",
    defaultPrice: 60,
  },
  {
    name: "Revisión eléctrica",
    description: "Prueba de batería, alternador y motor de arranque.",
    defaultPrice: 40,
  },
  {
    name: "Inspección de embrague",
    description: "Desmontaje de caja e inspección del kit de embrague.",
    defaultPrice: 150,
  },
];

export const seedServices = async (
  transaction?: Transaction,
): Promise<Service[]> => {
  const opts = transaction ? { transaction } : {};

  const existingCount = await Service.count(opts);
  if (existingCount > 0) {
    console.log("ℹ️  Servicios ya existen, omitiendo seeder.");
    return Service.findAll({ order: [["id", "ASC"]], ...opts });
  }

  const created = await Service.bulkCreate(
    SERVICES_DATA.map((s) => ({ ...s, active: true })),
    opts,
  );

  console.log(`✅ ${created.length} servicios creados.`);
  return created;
};
