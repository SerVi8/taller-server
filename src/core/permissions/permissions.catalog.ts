export const PERMISSION_KEYS = [
  "orders.view",
  "orders.manage",
  "orders.discount",
  "orders.cancel",
  "clients.view",
  "clients.manage",
  "inventory.view",
  "inventory.view_costs",
  "inventory.manage_products",
  "inventory.register_entries",
  "services.view",
  "services.manage",
  "expenses.manage",
  "reports.services",
  "reports.income",
  "users.manage",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export interface PermissionDefinition {
  key: PermissionKey;
  module: string;
  label: string;
  description: string;
}

export const PERMISSIONS_CATALOG: readonly PermissionDefinition[] = [
  // Órdenes de trabajo
  {
    key: "orders.view",
    module: "Órdenes de Trabajo",
    label: "Ver órdenes e informes",
    description:
      "Permite consultar el listado de órdenes, su detalle e imprimir proformas o notas.",
  },
  {
    key: "orders.manage",
    module: "Órdenes de Trabajo",
    label: "Crear y gestionar órdenes",
    description:
      "Permite abrir órdenes, avanzar etapas, registrar diagnóstico, servicios y repuestos.",
  },
  {
    key: "orders.discount",
    module: "Órdenes de Trabajo",
    label: "Aplicar descuentos",
    description:
      "Permite asignar o modificar montos de descuento sobre el total de la orden.",
  },
  {
    key: "orders.cancel",
    module: "Órdenes de Trabajo",
    label: "Cancelar órdenes",
    description:
      "Permite anular órdenes activas y retornar los repuestos asignados al stock.",
  },

  // Clientes y Vehículos
  {
    key: "clients.view",
    module: "Clientes y Vehículos",
    label: "Ver clientes y fichas clínicas",
    description:
      "Permite consultar clientes, padrón de vehículos e historial clínico por placa.",
  },
  {
    key: "clients.manage",
    module: "Clientes y Vehículos",
    label: "Registrar y editar clientes/vehículos",
    description:
      "Permite crear o actualizar propietarios, agregar vehículos y dar de baja registros.",
  },

  // Inventario
  {
    key: "inventory.view",
    module: "Inventario y Kardex",
    label: "Ver catálogo y existencias",
    description:
      "Permite consultar productos, stock disponible, precios de venta e historial de kardex.",
  },
  {
    key: "inventory.view_costs",
    module: "Inventario y Kardex",
    label: "Ver precios de compra (costos)",
    description:
      "Permite visualizar el costo de adquisición de los productos en inventario.",
  },
  {
    key: "inventory.manage_products",
    module: "Inventario y Kardex",
    label: "Crear y editar productos",
    description:
      "Permite dar de alta productos, modificar precios/stock mínimo o desactivarlos.",
  },
  {
    key: "inventory.register_entries",
    module: "Inventario y Kardex",
    label: "Registrar compras de stock",
    description:
      "Permite ingresar lotes de compra de mercadería al inventario.",
  },

  // Servicios
  {
    key: "services.view",
    module: "Catálogo de Servicios",
    label: "Ver catálogo de servicios",
    description:
      "Permite consultar los servicios estandarizados del taller y sus precios base.",
  },
  {
    key: "services.manage",
    module: "Catálogo de Servicios",
    label: "Crear y editar servicios",
    description:
      "Permite registrar nuevos servicios en el catálogo, cambiar precios base o desactivarlos.",
  },

  // Finanzas y Gastos
  {
    key: "expenses.manage",
    module: "Finanzas y Gastos",
    label: "Registrar y gestionar gastos del mes",
    description:
      "Permite registrar, editar, eliminar y consultar costos fijos y variables del taller.",
  },

  // Reportes
  {
    key: "reports.services",
    module: "Reportes",
    label: "Ver reporte de servicios más usados",
    description:
      "Permite consultar las estadísticas operativas de demanda de servicios.",
  },
  {
    key: "reports.income",
    module: "Reportes",
    label: "Ver reporte de ingresos y ganancias",
    description:
      "Permite acceder al reporte financiero de ingresos, costos de stock y utilidad bruta.",
  },

  // Seguridad y Usuarios
  {
    key: "users.manage",
    module: "Seguridad y Usuarios",
    label: "Gestionar usuarios, roles y permisos",
    description:
      "Permite administrar cuentas del personal y configurar la matriz de permisos por rol.",
  },
] as const;

export const DEFAULT_ROLE_DEFINITIONS: ReadonlyArray<{
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: readonly PermissionKey[];
}> = [
  {
    key: "admin",
    name: "Administrador",
    description: "Control total administrativo, financiero y operativo del sistema.",
    isSystem: true,
    permissions: PERMISSION_KEYS,
  },
  {
    key: "recepcionista",
    name: "Recepción / Encargado",
    description:
      "Atención al cliente, recepción/entrega de órdenes, clientes y compras de stock.",
    isSystem: false,
    permissions: [
      "orders.view",
      "orders.manage",
      "orders.discount",
      "orders.cancel",
      "clients.view",
      "clients.manage",
      "inventory.view",
      "inventory.register_entries",
      "services.view",
      "reports.services",
    ],
  },
  {
    key: "mecanico",
    name: "Mecánico",
    description:
      "Operación técnica en taller, diagnóstico, ejecución de órdenes y consulta de fichas.",
    isSystem: true,
    permissions: [
      "orders.view",
      "orders.manage",
      "clients.view",
      "clients.manage",
      "inventory.view",
      "services.view",
    ],
  },
];

export function getFallbackPermissionsForRole(roleKey: string): PermissionKey[] {
  if (roleKey === "admin") return [...PERMISSION_KEYS];
  const preset = DEFAULT_ROLE_DEFINITIONS.find((r) => r.key === roleKey);
  return preset ? [...preset.permissions] : ["orders.view", "clients.view"];
}
