import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { openUrl } from "../../shared/openUrl.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import {
    GH_HEADER,
    GITHUB_HOST,
    checkServer,
    freeName,
    ghLogin,
    ghStatus,
    isGitHub,
    parseTarget,
    signIn,
    suggestName,
} from "./connect.ts";
import { askSecret, waitFor } from "./dialogs.ts";
import { saveKey, saveValue } from "./keys.ts";
import { addArguments, addServerValues } from "./manage.ts";
import type { Values } from "./manage.ts";
import { runPiOrFail } from "./run.ts";
import type { Argument, Asked, Header } from "./store/offer.ts";
import { texts } from "./texts.ts";

const GITHUB_TOKENS = "https://github.com/settings/tokens";

// The dialogs of adding an MCP server and connecting to it. Each one returns what to say on
// coming back to the screen.

export interface Wanted {
    // An address or the command that starts it; without it, it is asked.
    target?: string;
    // The name it gets in mcp.json; without it, taken from the target.
    name?: string;
    // What it needs to be given.
    env?: Asked[] | undefined;
    args?: Argument[] | undefined;
    headers?: Header[] | undefined;
    fill?: Asked[] | undefined;
    // A known one, chosen from the list: added for all the projects without asking.
    trusted?: boolean;
    // Where its keys are made.
    page?: string | undefined;
    servers: readonly { name: string; target: string }[];
}

interface Added {
    name: string;
    url: string | undefined;
    project: boolean;
    // Whether it already sends something of its own to get in.
    hasKey?: boolean | undefined;
    page?: string | undefined;
}

// Where to save it: for every project or only for this one.
export async function askProject(ctx: ExtensionContext) {
    const { user, project } = texts().scopes;
    const chosen = await ctx.ui.select(texts().scopeQuestion, [user, project]);
    return chosen === undefined ? undefined : chosen === project;
}

const fileOf = (ctx: ExtensionContext, project: boolean) =>
    join(project ? join(ctx.cwd, CONFIG_DIR_NAME) : getAgentDir(), "mcp.json");

const labelOf = ({ name, required, description }: Asked) =>
    texts().server.ask(escapeLine(name), required, escapeLine(description ?? ""));

// The parts of the address written "{name}".
async function fillAddress(ctx: ExtensionContext, address: string, parts: readonly Asked[]) {
    let filled = address;
    for (const part of parts) {
        for (;;) {
            const value = (await ctx.ui.input(labelOf(part), part.name))?.trim();
            if (!value) {
                return undefined;
            }
            // Only what cannot change whose address it is.
            if (/^[A-Za-z0-9._~-]+$/.test(value)) {
                filled = filled.replaceAll(`{${part.name}}`, value);
                break;
            }
            ctx.ui.notify(texts().server.badPart, "warning");
        }
    }
    return filled;
}

// What is typed, hidden if it is a secret; undefined if the box is closed.
const askValue = (ctx: ExtensionContext, asked: Asked) =>
    asked.secret
        ? askSecret(ctx, labelOf(asked))
        : ctx.ui.input(labelOf(asked), asked.name).then((value) => value?.trim());

// The values of its variables, headers and arguments, or undefined if it was left. Secrets are
// saved like keys.
async function askAll(ctx: ExtensionContext, server: string, wanted: Wanted): Promise<Values | undefined> {
    const env: [string, string][] = [];
    for (const each of wanted.env ?? []) {
        const value = await askSecret(ctx, texts().server.variable(server, escapeLine(each.name), each.required));
        if (value === undefined) {
            return undefined;
        }
        if (value) {
            env.push([each.name, saveValue(getAgentDir(), server, each.name, value)]);
        } else if (each.required) {
            // Taken from the environment.
            env.push([each.name, `\${${each.name}}`]);
        }
    }
    const args: string[] = [];
    for (const each of wanted.args ?? []) {
        const value = await askValue(ctx, each);
        if (!value) {
            return undefined;
        }
        args.push(...(each.flag ? [each.flag, value] : [value]));
    }
    const headers: [string, string][] = [];
    for (const each of wanted.headers ?? []) {
        const value = await askValue(ctx, each);
        if (value === undefined || (!value && each.required)) {
            return undefined;
        }
        if (value) {
            headers.push([each.name, headerValue(server, each, value)]);
        }
    }
    return { env, args, headers };
}

function headerValue(server: string, header: Header, typed: string) {
    const agentDir = getAgentDir();
    const sent = header.template?.replace(/\{[^}]*\}/, () => typed);
    if (header.name.toLowerCase() === "authorization" && sent === undefined) {
        return saveKey(agentDir, server, typed);
    }
    return header.secret ? saveValue(agentDir, server, header.name, sent ?? typed) : (sent ?? typed);
}

export async function addServer(ctx: ExtensionContext, wanted: Wanted): Promise<string | undefined> {
    const t = texts();
    const typed = wanted.target ?? (await ctx.ui.input(t.serverTarget, "https://mcp.example.com/mcp  ·  npx -y …"));
    if (!typed?.trim()) {
        return undefined;
    }
    const filled = wanted.fill ? await fillAddress(ctx, typed, wanted.fill) : typed;
    if (filled === undefined) {
        return undefined;
    }
    const { text: target, url } = parseTarget(filled);
    // Not asked: adding the same one again replaces it, and another takes a number.
    const name = freeName(wanted.name ?? suggestName(target), wanted.servers, target);
    const project = wanted.trusted ? false : await askProject(ctx);
    if (project === undefined) {
        return undefined;
    }
    const warning = url ? t.confirmRemoteText : t.confirmServerText;
    if (!wanted.trusted && !(await ctx.ui.confirm(t.confirmServer, warning(name, escapeLine(target))))) {
        return undefined;
    }
    const values = await askAll(ctx, name, wanted);
    if (values === undefined) {
        return undefined;
    }
    const server = { name, url, project, page: wanted.page };
    if (isGitHub(url)) {
        return withGitHub(ctx, server);
    }
    return save(ctx, server, target, values);
}

// Writes it with pi's own command, and sees whether it answers.
async function save(ctx: ExtensionContext, server: Added, target: string, values: Values) {
    await runPiOrFail(addArguments(server.name, target, server.project, values), { cwd: ctx.cwd });
    if (server.project && !ctx.isProjectTrusted()) {
        return texts().done.untrusted;
    }
    return connect(ctx, { ...server, hasKey: (values.headers?.length ?? 0) > 0 });
}

export async function connect(ctx: ExtensionContext, server: Added): Promise<string> {
    const t = texts();
    const check = () =>
        waitFor(ctx, t.server.checking(server.name), (signal) => checkServer(server.name, ctx.cwd, signal));
    let status = await check();
    if (status.state === "needs-auth" && server.url) {
        // Why it did not get in: its key was refused, or there was no sign-in.
        let why = t.server.refused(server.name);
        if (!server.hasKey) {
            const reply = await waitFor(ctx, t.server.signingIn(server.name), (signal, say) => {
                say(t.server.browser);
                return signIn(server.name, server.project, ctx.cwd, signal, (address) =>
                    say(`${t.server.browser}\n\n${address}`),
                );
            });
            if (reply.ok) {
                status = await check();
            } else {
                why = t.server.notSignedIn(server.name, escapeText(reply.error));
            }
        }
        if (status.state === "needs-auth") {
            // A token is the other way in.
            return askToken(ctx, server, why);
        }
    }
    if (status.state === "connected") {
        return t.server.connected(server.name, status.tools);
    }
    // Some ask for their token in another way, or for more than that.
    return addValue(ctx, server, t.server.failed(server.name, escapeText(status.error ?? status.state)));
}

// Writes what was given into the server that is there, and connects again.
async function complete(ctx: ExtensionContext, server: Added, values: Values) {
    addServerValues(fileOf(ctx, server.project), server.name, values);
    return connect(ctx, { ...server, hasKey: server.hasKey || (values.headers?.length ?? 0) > 0 });
}

async function askToken(ctx: ExtensionContext, server: Added, why: string): Promise<string> {
    if (server.page) {
        openUrl(server.page);
    }
    const key = await askSecret(ctx, `${why}\n\n${texts().server.key(server.name, server.page)}`);
    if (!key) {
        return texts().server.pending(server.name);
    }
    return complete(ctx, server, { headers: [["Authorization", saveKey(getAgentDir(), server.name, key)]] });
}

// A token, another header or a variable for a server that is there. Says `left` if nothing is
// given.
export async function addValue(ctx: ExtensionContext, server: Added, left: string): Promise<string> {
    const t = texts().server;
    const options = server.url ? [t.addToken, t.addHeader, t.leave] : [t.addVariable, t.leave];
    const chosen = await ctx.ui.select(left, options);
    if (chosen === t.addToken) {
        return askToken(ctx, server, "");
    }
    if (chosen !== t.addHeader && chosen !== t.addVariable) {
        return left;
    }
    const isHeader = chosen === t.addHeader;
    const name = (await ctx.ui.input(isHeader ? t.headerName : t.variableName, isHeader ? "X-API-Key" : "API_KEY"))?.trim();
    if (!name) {
        return left;
    }
    if (!(isHeader ? /^[A-Za-z0-9-]+$/ : /^[A-Za-z_]\w*$/).test(name)) {
        ctx.ui.notify(t.badPart, "warning");
        return addValue(ctx, server, left);
    }
    const value = await askSecret(ctx, t.value(name));
    if (!value) {
        return left;
    }
    const saved: [string, string][] = [[name, saveValue(getAgentDir(), server.name, name, value)]];
    return complete(ctx, server, isHeader ? { headers: saved } : { env: saved });
}

// GitHub: the session of `gh`, signing into it in the browser if needed. Without `gh`, a token.
export async function withGitHub(ctx: ExtensionContext, server: Added): Promise<string> {
    const t = texts();
    const target = `https://${GITHUB_HOST}/mcp/`;
    const withToken = async () => {
        openUrl(GITHUB_TOKENS);
        const key = await askSecret(ctx, t.server.key(server.name, GITHUB_TOKENS));
        return key
            ? save(ctx, server, target, { headers: [["Authorization", saveKey(getAgentDir(), server.name, key)]] })
            : t.server.pending(server.name);
    };
    const gh = await ghStatus();
    if (gh === "missing") {
        return withToken();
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
            const chosen = await ctx.ui.select(t.github.notSignedIn, [t.server.addToken, t.server.leave]);
            return chosen === t.server.addToken ? withToken() : t.server.pending(server.name);
        }
    }
    return save(ctx, server, target, { headers: [["Authorization", GH_HEADER]] });
}
