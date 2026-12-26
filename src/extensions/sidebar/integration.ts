// Un servidor MCP o un plugin, y si está disponible.
export interface Integration {
    name: string;
    status: "list" | "connecting" | "down";
}
