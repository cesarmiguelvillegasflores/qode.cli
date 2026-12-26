// Los paneles de la columna, de arriba abajo. Los procesos y los todos
// solo están si hay alguno.
export const PANELS = ["status", "changes", "processes", "todos"] as const;
export type Panel = (typeof PANELS)[number];
