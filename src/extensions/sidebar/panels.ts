// The column's panels, from top to bottom. Processes and todos are only there if there is any.
export const PANELS = ["status", "changes", "processes", "todos"] as const;
export type Panel = (typeof PANELS)[number];
