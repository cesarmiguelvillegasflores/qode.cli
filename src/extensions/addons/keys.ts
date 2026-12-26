import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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
export function saveKey(agentDir: string, server: string, key: string) {
    const variable = /^\$\{[A-Za-z_]\w*\}$/.exec(key.trim())?.[0];
    if (variable) {
        return `Bearer ${variable}`;
    }
    const path = keyPath(agentDir, server);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, `Bearer ${key.trim().replace(/^Bearer\s+/i, "")}`, { mode: 0o600 });
    // The mode above only counts for a new file.
    chmodSync(path, 0o600);
    return keyHeader(path);
}

export const removeKey = (agentDir: string, server: string) => rmSync(keyPath(agentDir, server), { force: true });
