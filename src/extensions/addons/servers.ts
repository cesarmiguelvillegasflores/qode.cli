import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { openUrl } from "../../shared/openUrl.ts";
import { escapeLine } from "../../shared/text.ts";
import { GH_HEADER, checkServer, ghLogin, ghStatus, isGitHub, parseTarget, signIn, suggestName } from "./connect.ts";
import { askSecret, waitFor } from "./dialogs.ts";
import { saveKey, saveVariable } from "./keys.ts";
import { addArguments, isServerName } from "./manage.ts";
import { runPiOrFail } from "./run.ts";
import { texts } from "./texts.ts";

// The dialogs of adding an MCP server and connecting to it. Each one returns what to say on
// coming back to the screen.

export interface Wanted {
    // An address or the command that starts it; without it, it is asked.
    target?: string;
    name?: string;
    // It only takes a key.
    key?: boolean;
    // Environment variables it uses.
    env?: { name: string; required: boolean }[];
}

interface Added {
    name: string;
    target: string;
    url: string | undefined;
    project: boolean;
    env: [name: string, value: string][];
}

// Where to save it: for every project or only for this one.
export async function askProject(ctx: ExtensionContext) {
    const { user, project } = texts().scopes;
    const chosen = await ctx.ui.select(texts().scopeQuestion, [user, project]);
    return chosen === undefined ? undefined : chosen === project;
}

async function askName(ctx: ExtensionContext, suggestion: string) {
    for (;;) {
        const typed = await ctx.ui.input(texts().serverName(suggestion), suggestion);
        if (typed === undefined) {
            return undefined;
        }
        const name = typed.trim() || suggestion;
        if (isServerName(name)) {
            return name;
        }
        // Where it is seen, and asked again: what was typed is not lost in the screen's last line.
        ctx.ui.notify(texts().badName, "warning");
    }
}

export async function addServer(ctx: ExtensionContext, wanted: Wanted = {}): Promise<string | undefined> {
    const t = texts();
    const typed = wanted.target ?? (await ctx.ui.input(t.serverTarget, "https://mcp.example.com/mcp  ·  npx -y …"));
    if (!typed?.trim()) {
        return undefined;
    }
    const { text: target, url } = parseTarget(typed);
    const name = await askName(ctx, wanted.name ?? suggestName(target));
    if (name === undefined) {
        return undefined;
    }
    const project = await askProject(ctx);
    const warning = url ? t.confirmRemoteText : t.confirmServerText;
    if (project === undefined || !(await ctx.ui.confirm(t.confirmServer, warning(name, escapeLine(target))))) {
        return undefined;
    }
    const env = await askVariables(ctx, name, wanted.env ?? []);
    if (env === undefined) {
        return undefined;
    }
    const server = { name, target, url, project, env };
    if (isGitHub(url)) {
        return withGitHub(ctx, server);
    }
    if (wanted.key && url) {
        return withKey(ctx, server);
    }
    return save(ctx, server);
}

// The value of each variable: pasted and saved like a key, or taken from the environment.
async function askVariables(ctx: ExtensionContext, server: string, variables: { name: string; required: boolean }[]) {
    const values: Added["env"] = [];
    for (const { name, required } of variables) {
        const value = await askSecret(ctx, texts().server.variable(server, name, required));
        if (value === undefined) {
            return undefined;
        }
        if (value) {
            values.push([name, saveVariable(getAgentDir(), server, name, value)]);
        } else if (required) {
            values.push([name, `\${${name}}`]);
        }
    }
    return values;
}

// Writes it with pi's own command, and sees whether it answers.
async function save(ctx: ExtensionContext, server: Added, header?: string) {
    const t = texts();
    await runPiOrFail(addArguments(server.name, server.target, server.project, header, server.env), { cwd: ctx.cwd });
    if (server.project && !ctx.isProjectTrusted()) {
        return t.done.untrusted;
    }
    return connect(ctx, server, header !== undefined);
}

export async function connect(
    ctx: ExtensionContext,
    server: Pick<Added, "name" | "url" | "project" | "target" | "env">,
    hasKey: boolean,
): Promise<string> {
    const t = texts();
    const check = () =>
        waitFor(ctx, t.server.checking(server.name), (signal) => checkServer(server.name, ctx.cwd, signal));
    let status = await check();
    if (status.state === "needs-auth" && server.url && !hasKey) {
        const reply = await waitFor(ctx, t.server.signingIn(server.name), (signal, say) => {
            say(t.server.browser);
            return signIn(server.name, server.project, ctx.cwd, signal, (address) =>
                say(`${t.server.browser}\n\n${address}`),
            );
        });
        if (!reply.ok) {
            // The server does not offer it, or it was not finished: a key is the other way.
            const chosen = await ctx.ui.select(t.server.notSignedIn(server.name, escapeLine(reply.error)), [
                t.server.pasteKey,
                t.server.later,
            ]);
            return chosen === t.server.pasteKey
                ? withKey(ctx, { ...server, env: server.env })
                : t.server.pending(server.name);
        }
        status = await check();
    }
    if (status.state === "connected") {
        return t.server.connected(server.name, status.tools);
    }
    if (status.state === "needs-auth") {
        return t.server.refused(server.name);
    }
    return t.server.failed(server.name, escapeLine(status.error ?? status.state));
}

async function withKey(ctx: ExtensionContext, server: Added): Promise<string> {
    const key = await askSecret(ctx, texts().server.key(server.name));
    return key ? save(ctx, server, saveKey(getAgentDir(), server.name, key)) : texts().server.pending(server.name);
}

// GitHub: the session of `gh`, signing into it in the browser if needed, or a key.
export async function withGitHub(ctx: ExtensionContext, server: Added): Promise<string | undefined> {
    const t = texts();
    const gh = await ghStatus();
    const options = [...(gh === "missing" ? [] : [t.github.useGh]), t.server.pasteKey];
    const chosen = await ctx.ui.select(t.github.how, options);
    if (chosen === t.server.pasteKey) {
        return withKey(ctx, server);
    }
    if (chosen !== t.github.useGh) {
        return undefined;
    }
    if (gh === "signed-out") {
        const signed = await waitFor(ctx, t.github.signingIn, (signal, say) => {
            say(t.github.asking);
            return ghLogin(signal, (code, url) => {
                openUrl(url);
                say(t.github.typeCode(code, url));
            });
        });
        if (!signed) {
            return t.github.notSignedIn;
        }
    }
    return save(ctx, server, GH_HEADER);
}
