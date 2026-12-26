import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Servers added or changed while qode.cli is open are registered in the session, to be used
// without /reload. Those mcp.json had when the session started are read again only with it.

type Configs = ReadonlyMap<string, Record<string, unknown>>;
type Registry = Pick<ExtensionAPI, "registerMcpServer" | "unregisterMcpServer">;

// To see what changed. Only kept in memory: it may hold secrets.
const written = (configs: Configs) => new Map([...configs].map(([name, entry]) => [name, JSON.stringify(entry)]));

export function createLive(pi: Registry) {
    let atStart = new Set<string>();
    let seen = new Map<string, string>();
    const registered = new Map<string, string>();
    // Without pi's MCP support there is nothing to register in.
    let isPossible = false;

    const forget = (name: string) => {
        registered.delete(name);
        pi.unregisterMcpServer(name);
    };

    return {
        start(configs: Configs, possible: boolean) {
            seen = written(configs);
            atStart = new Set(seen.keys());
            registered.clear();
            isPossible = possible;
        },
        // Whether the session has it, connected or not.
        has: (name: string) => atStart.has(name) || registered.has(name),
        // Brings the session up to date. `acted` is the server the user just did something with.
        // `stale` says that something is only seen with /reload.
        sync(configs: Configs, isDown: (name: string) => boolean, acted?: string) {
            const now = written(configs);
            const loaded: string[] = [];
            let stale = [...atStart].some(
                (name) => now.get(name) !== seen.get(name) || (name === acted && isDown(name)),
            );
            for (const name of [...registered.keys()]) {
                if (configs.get(name)?.["enabled"] === false || !configs.has(name)) {
                    forget(name);
                }
            }
            for (const [name, entry] of configs) {
                const text = now.get(name)!;
                const isSame = registered.get(name) === text;
                if (atStart.has(name) || entry["enabled"] === false || (isSame && !isDown(name))) {
                    continue;
                }
                if (!isPossible) {
                    stale = true;
                    continue;
                }
                try {
                    // Registering the same again does not connect again.
                    if (isSame) {
                        forget(name);
                    }
                    pi.registerMcpServer(name, entry as Parameters<Registry["registerMcpServer"]>[1]);
                    registered.set(name, text);
                    loaded.push(name);
                } catch {
                    stale = true;
                }
            }
            seen = now;
            return { loaded, stale };
        },
    };
}

export type Live = ReturnType<typeof createLive>;
