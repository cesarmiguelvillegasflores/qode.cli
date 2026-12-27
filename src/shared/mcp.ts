import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// What pi lets an extension know about MCP servers.

// Pi treats "my-server" and "my_server" alike.
export const settingKey = (name: string) => name.replace(/[^A-Za-z0-9_]/g, "_");

/**
 * Pi does not tell extensions whether a server is connected, so it is deduced: it is if it
 * registered tools, and it is connecting if its namespace is still pending.
 */
export function statusOf(
    server: string,
    pi: Pick<ExtensionAPI, "getAllTools" | "getPendingNamespaces">,
): "list" | "connecting" | "down" {
    const isTheirs = (space: { name: string; aliases?: readonly string[] } | undefined) =>
        space?.aliases?.includes(server) || space?.name === `mcp__${settingKey(server)}`;
    // Those of a server that was taken away stay, hidden.
    if (pi.getAllTools().some((tool) => tool.exposure !== "hidden" && isTheirs(tool.namespace))) {
        return "list";
    }
    return pi.getPendingNamespaces().some(({ namespace }) => isTheirs(namespace)) ? "connecting" : "down";
}
