// An MCP server that can be added from the store.

// "account": sign in from the browser. "key": only a key. "open": no account. "remote": not
// known until connecting. "local": a program on this computer.
export type Access = "account" | "key" | "open" | "remote" | "local";

export interface Variable {
    name: string;
    required: boolean;
    secret: boolean;
    description?: string | undefined;
}

export interface Offer {
    // The name proposed for it in mcp.json.
    id: string;
    title: string;
    // Empty for the featured ones, whose text is in both languages (texts.ts).
    description: string;
    access: Access;
    // Its address, or the command that starts it.
    target: string;
    env?: Variable[] | undefined;
    page?: string | undefined;
    featured: boolean;
}
