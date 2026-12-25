// Los paneles de la columna, de arriba abajo. Los procesos y los todos
// solo están si hay alguno.
export const PANELES = ["estado", "cambios", "procesos", "todos"] as const;
export type Panel = (typeof PANELES)[number];
