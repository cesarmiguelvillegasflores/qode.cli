// The column's panels, from top to bottom. Processes, subagents and todos are only there if there
// is any, and sessions with another one of the project open.
export const PANELS = ["status", "sessions", "changes", "processes", "subagents", "todos"] as const;
export type Panel = (typeof PANELS)[number];
