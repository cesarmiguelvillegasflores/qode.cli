// Los paneles de la columna, de arriba abajo.
export const PANELES = ["estado", "todos", "cambios"] as const;
export type Panel = (typeof PANELES)[number];
