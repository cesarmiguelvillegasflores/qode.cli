import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// The keys the user pastes: one file per server in the agent's folder, which only they can read,
// and mcp.json only points to it. They are not encrypted. `permissions` treats the folder as one
// with secrets, so the agent cannot read it without permission.
export const KEYS_FOLDER = "qode-keys";

export function keyPath(agentDir: string, server: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(server)) {
        throw new Error(`Not a server name: ${server}`);
    }
    return join(agentDir, KEYS_FOLDER, server);
}

// The header's value: pi runs what starts with "!" and sends what it prints.
export function keyHeader(path: string) {
    return `!cat '${path.replaceAll("\\", "/").replaceAll("'", `'\\''`)}'`;
}

// An environment variable named instead of a key is left to pi, and nothing is saved.
const named = (value: string) => /^\$\{[A-Za-z_]\w*\}$/.exec(value.trim())?.[0];

// Writes the file and returns what mcp.json says to read it.
function save(path: string, content: string) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, content, { mode: 0o600 });
    // The mode above only counts for a new file.
    chmodSync(path, 0o600);
    return keyHeader(path);
}

// For the Authorization header.
export function saveKey(agentDir: string, server: string, key: string) {
    const variable = named(key);
    return variable
        ? `Bearer ${variable}`
        : save(keyPath(agentDir, server), `Bearer ${key.trim().replace(/^Bearer\s+/i, "")}`);
}

// For a variable of a local server or another header of a remote one: "server.NAME", as server
// names have no dots.
export function saveValue(agentDir: string, server: string, name: string, value: string) {
    if (!/^[A-Za-z_][\w-]*$/.test(name)) {
        throw new Error(`Not the name of a variable or header: ${name}`);
    }
    return named(value) ?? save(`${keyPath(agentDir, server)}.${name}`, value.trim());
}

// The key of a server and its variables.
export function removeKey(agentDir: string, server: string) {
    const path = keyPath(agentDir, server);
    const folder = dirname(path);
    if (!existsSync(folder)) {
        return;
    }
    for (const file of readdirSync(folder)) {
        if (file === server || file.startsWith(`${server}.`)) {
            rmSync(join(folder, file), { force: true });
        }
    }
}
