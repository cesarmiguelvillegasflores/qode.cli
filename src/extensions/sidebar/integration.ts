// An MCP server or a plugin, and whether it is available.
export interface Integration {
    name: string;
    status: "list" | "connecting" | "down";
}
