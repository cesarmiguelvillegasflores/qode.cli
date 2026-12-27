import { basename } from "node:path";
import { complaint, run, runPi } from "./run.ts";
import { words } from "./manage.ts";

// Connecting to an MCP server: what was typed, whether it answers, and signing in.

// pi asks GitHub for a sign-in it does not offer: it needs a key, which `gh` can give.
export const GITHUB_HOST = "api.githubcopilot.com";
export const GH_HEADER = "!echo Bearer $(gh auth token)";
const SIGN_IN_SECONDS = 300;

// An address, also if it was typed without "https://", or the command of a local server.
export function parseTarget(typed: string) {
    const text = typed.trim();
    if (/^https?:\/\//i.test(text)) {
        return { text, url: text };
    }
    if (/^[\w-]+(\.[\w-]+)+(:\d+)?\/\S*$/.test(text)) {
        return { text: `https://${text}`, url: `https://${text}` };
    }
    return { text, url: undefined };
}

export function isGitHub(url: string | undefined) {
    try {
        return url !== undefined && new URL(url).hostname === GITHUB_HOST;
    } catch {
        return false;
    }
}

// A name to start from, taken from the address or from the package the command runs.
export function suggestName(typed: string) {
    const { text, url } = parseTarget(typed);
    let name = "";
    if (url) {
        if (isGitHub(url)) {
            return "github";
        }
        try {
            const host = new URL(url).hostname.split(".");
            name = host.slice(0, -1).filter((part) => !["mcp", "api", "www"].includes(part)).at(-1) ?? host[0]!;
        } catch {
            // Not an address after all.
        }
    } else {
        const [command = "", ...args] = words(text);
        const runners = /^(npx|uvx|bunx|pnpm|yarn|node|python3?|docker)$/;
        const rest = runners.test(basename(command)) ? args : [command, ...args];
        const chosen = rest.find((each) => !each.startsWith("-") && !["run", "dlx"].includes(each)) ?? command;
        const parts = /^(?:@([^/]+)\/)?([^@]*)/.exec(chosen);
        const [scope, bare = ""] = [parts?.[1], parts?.[2]];
        name = basename(scope && bare === "mcp" ? scope : bare)
            .replace(/\.(m?js|ts|py)$/, "")
            .replace(/^(mcp-server-|server-|mcp-)/, "")
            .replace(/(-mcp-server|-mcp|-server)$/, "");
    }
    name = name.replace(/[^A-Za-z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
    return /[A-Za-z]/.test(name) ? name : "server";
}

// The name, unless another server has it: then with a number.
export function freeName(wanted: string, servers: readonly { name: string; target: string }[], target: string) {
    for (let number = 1; ; number++) {
        const name = number === 1 ? wanted : `${wanted}-${number}`;
        const taken = servers.find((server) => server.name === name);
        if (!taken || taken.target === target) {
            return name;
        }
    }
}

export interface Status {
    // pi's: "connected", "needs-auth", "failed", "disabled"…
    state: string;
    tools: number;
    error?: string | undefined;
}

// `pi mcp list` connects to every server; it exits with an error if any is not connected.
export async function checkServer(name: string, cwd: string, signal?: AbortSignal): Promise<Status> {
    const result = await runPi(["mcp", "list", "--json"], { cwd, signal, timeout: 120_000 });
    try {
        const { servers } = JSON.parse(result.stdout.slice(result.stdout.indexOf("{"))) as {
            servers: { name: string; state: string; tools: unknown[]; error?: string }[];
        };
        const found = servers.find((server) => server.name === name);
        if (found) {
            return { state: found.state, tools: found.tools.length, error: found.error };
        }
    } catch {
        // What it said is the error.
    }
    return { state: "failed", tools: 0, error: complaint(result) };
}

// pi opens the browser and waits for it to come back.
export async function signIn(
    name: string,
    project: boolean,
    cwd: string,
    signal: AbortSignal,
    onAddress: (url: string) => void,
) {
    let shown = false;
    const result = await runPi(["mcp", "login", name, ...(project ? ["-l"] : []), "--timeout", String(SIGN_IN_SECONDS)], {
        cwd,
        signal,
        timeout: (SIGN_IN_SECONDS + 30) * 1000,
        onOutput: (output) => {
            const url = /in your browser:\s*\n(https?:\/\/\S+)\s*\n/.exec(output)?.[1];
            if (url && !shown) {
                shown = true;
                onAddress(url);
            }
        },
    });
    if (result.code === 0) {
        return { ok: true as const };
    }
    // Without the address it showed, which says nothing about why. Empty if the user left it.
    const why = result.stderr.replace(/Sign in to MCP server[^\n]*\n\s*https?:\/\/\S+\n?/g, "");
    return { ok: false as const, error: signal.aborted ? "" : complaint({ ...result, stderr: why }) };
}

export type Gh = "ready" | "signed-out" | "missing";

export async function ghStatus(file = "gh"): Promise<Gh> {
    try {
        const { code } = await run(file, ["auth", "status", "--hostname", "github.com"], { timeout: 20_000 });
        return code === 0 ? "ready" : "signed-out";
    } catch {
        return "missing";
    }
}

// Without a terminal gh prints a one-time code and the page where to type it, and waits.
export async function ghLogin(signal: AbortSignal, onCode: (code: string, url: string) => void, file = "gh") {
    let shown = false;
    const result = await run(file, ["auth", "login", "--web", "--hostname", "github.com", "--git-protocol", "https"], {
        signal,
        timeout: 15 * 60_000,
        onOutput: (output) => {
            const code = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(output)?.[1];
            const url = /(https:\/\/\S+\/login\/device)\b/.exec(output)?.[1];
            if (code && url && !shown) {
                shown = true;
                onCode(code, url);
            }
        },
    });
    return result.code === 0;
}
