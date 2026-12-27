// An MCP server that can be added from the store.

// "account": sign in from the browser. "key": only a key. "open": no account. "remote": not
// known until connecting. "local": a program on this computer.
export type Access = "account" | "key" | "open" | "remote" | "local";

// Something to be given when adding one.
export interface Asked {
    name: string;
    required: boolean;
    secret: boolean;
    description?: string | undefined;
}

export interface Header extends Asked {
    // What is sent, with "{…}" where what is asked goes.
    template?: string | undefined;
}

export interface Argument extends Asked {
    // For a named one, as "--db".
    flag?: string | undefined;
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
    // Variables of a local one.
    env?: Asked[] | undefined;
    // Words its command takes.
    args?: Argument[] | undefined;
    // Headers of a remote one.
    headers?: Header[] | undefined;
    // Parts of its address, written "{name}" in it.
    fill?: Asked[] | undefined;
    page?: string | undefined;
    featured: boolean;
}
