// Los paneles de la columna, de arriba abajo. Los todos solo están si hay pasos.
export const PANELES = ["estado", "cambios", "todos"] as const;
export type Panel = (typeof PANELES)[number];
