// The tools with which the model runs shell commands. Permissions must treat them alike: one
// left out would be a way to skip them.

// The `processes` extension's: like bash, but without waiting for the command to end.
export const BACKGROUND_TOOL = "bash_background";

export function runsCommands(tool: string) {
    return tool === "bash" || tool === BACKGROUND_TOOL;
}
