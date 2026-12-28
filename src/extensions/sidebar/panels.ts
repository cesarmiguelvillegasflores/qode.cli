// The column's panels, from top to bottom. Processes, subagents and todos are only there if there
// is any.
export const PANELS = ["status", "changes", "processes", "subagents", "todos"] as const;
export type Panel = (typeof PANELS)[number];
