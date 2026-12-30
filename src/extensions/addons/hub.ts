import { setTimeout as sleep } from "node:timers/promises";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { statusOf } from "../../shared/mcp.ts";
import type { AddonsSection } from "../../shared/screens.ts";
import { escapeLine } from "../../shared/text.ts";
import { add, choose } from "./actions.ts";
import type { Outcome } from "./actions.ts";
import { waitFor } from "./dialogs.ts";
import { details, entries } from "./entries.ts";
import type { Entry, Store } from "./entries.ts";
import { readInventory, serverConfigs } from "./inventory.ts";
import type { Inventory } from "./inventory.ts";
import type { Live } from "./live.ts";
import { keepScreen, overScreen } from "./over.ts";
import { browse } from "./screen.ts";
import { pluginShelf } from "./store/plugins.ts";
import { serverShelf } from "./store/servers.ts";
import type { Rows, Shelf } from "./store/shelf.ts";
import { skillShelf } from "./store/skills.ts";
import { texts } from "./texts.ts";
import { toolList } from "./tools.ts";

// The screens of skills, MCP servers and plugins: one for each, with what the user has and
// what can be got.

export const SECTIONS: readonly AddonsSection[] = ["skills", "mcp", "extensions"];

const SHELVES: Record<AddonsSection, Shelf> = { skills: skillShelf, mcp: serverShelf, extensions: pluginShelf };

// How often it is looked at while connecting, and for how long.
const EVERY = 300;
const PATIENCE = 60_000;
// Pi takes a moment to start connecting what was just registered.
const GRACE = 3_000;

// Until none of them is connecting.
async function settled(pi: ExtensionAPI, names: readonly string[], signal: AbortSignal, grace = 0) {
    const started = Date.now();
    const waiting = () =>
        names.some((name) => {
            const status = statusOf(name, pi);
            return status === "connecting" || (status === "down" && Date.now() - started < grace);
        });
    while (!signal.aborted && waiting() && Date.now() - started < PATIENCE) {
        await sleep(EVERY, undefined, { signal, ref: false }).catch(() => {});
    }
}

function read(pi: ExtensionAPI, ctx: ExtensionContext, live: Live) {
    return readInventory({
        cwd: ctx.cwd,
        agentDir: getAgentDir(),
        projectTrusted: ctx.isProjectTrusted(),
        commands: pi.getCommands(),
        tools: pi.getAllTools().filter(({ exposure }) => exposure !== "hidden"),
        registered: pi.getMcpServers(),
        connecting: (server) => statusOf(server, pi) === "connecting",
        loaded: live.has,
    });
}

// What was done to a server is taken into the session. Returns what else there is to say.
async function apply(pi: ExtensionAPI, ctx: ExtensionContext, live: Live, said: string, acted?: string) {
    const configs = serverConfigs(ctx.cwd, getAgentDir(), ctx.isProjectTrusted());
    const { loaded, stale } = live.sync(configs, (name) => statusOf(name, pi) === "down", acted);
    if (loaded.length > 0) {
        await waitFor(ctx, texts().server.loading(loaded.join(", ")), (signal) => settled(pi, loaded, signal, GRACE));
    }
    return stale && !said.includes("/reload") ? `${said} ${texts().server.reload}` : said;
}

// Until the user closes it or leaves it for something else.
export async function openHub(pi: ExtensionAPI, context: ExtensionContext, live: Live, first: AddonsSection) {
    const ctx = overScreen(context);
    // The screen closed to do something, still drawn behind it.
    let screen: Component | undefined;
    let section = first;
    let picked: string | undefined;
    let said: string | undefined;
    // What was searched in the section shown.
    let found: Rows | undefined;
    let inventory: Inventory | undefined;
    for (;;) {
        const t = texts();
        // Read again after each change.
        if (!inventory) {
            inventory = await read(pi, ctx, live);
            for (const error of inventory.errors) {
                ctx.ui.notify(escapeLine(error), "warning");
            }
        }
        const current = inventory;
        const shelf = SHELVES[section];
        const store = (): Store => ({
            rows: (found ?? shelf.featured)(current),
            search: { title: shelf.search.title(found !== undefined), help: shelf.search.help() },
            searched: found !== undefined,
        });
        // While some server is connecting, the rows change when it ends.
        const busy = section === "mcp" ? current.servers.filter(({ state }) => state === "connecting") : [];
        const closed = new AbortController();
        const connected = async () => {
            await settled(pi, busy.map(({ name }) => name), closed.signal);
            if (closed.signal.aborted) {
                return undefined;
            }
            inventory = await read(pi, ctx, live);
            return entries(section, inventory, { ...store(), rows: (found ?? shelf.featured)(inventory) });
        };
        const chosen = await browse<Entry>(ctx, {
            title: t.title,
            tabs: { labels: SECTIONS.map((each) => t.tabs[each]), current: SECTIONS.indexOf(section) },
            items: entries(section, current, store()),
            markdown: (entry) =>
                entry.kind === "server"
                    ? `${details(entry, current)}\n\n${toolList(entry.server.name, pi.getAllTools(), t.toolList)}`
                    : details(entry, current),
            missing: (entry) => (entry.kind === "store" ? entry.row.missing?.() : undefined),
            texts: t,
            picked,
            note: said,
            shown: (drawn) => (screen = drawn),
            later:
                busy.length > 0
                    ? connected()
                    : found
                      ? undefined
                      : shelf.popular?.().then((more) => more && entries(section, current, store())),
        });
        closed.abort();
        said = undefined;
        if (chosen && "tab" in chosen) {
            section = SECTIONS[chosen.tab]!;
            picked = found = undefined;
            continue;
        }
        if (!chosen) {
            if (!found) {
                return;
            }
            // Esc on what was searched goes back to the whole screen.
            found = undefined;
            picked = "search";
            continue;
        }
        const entry = chosen.item;
        picked = entry.id;
        let outcome: Outcome;
        const away = keepScreen(ctx, screen);
        try {
            try {
                if (entry.kind === "search") {
                    const rows = await shelf.search.run(ctx);
                    if (rows) {
                        found = rows;
                        picked = undefined;
                    }
                    continue;
                }
                outcome =
                    entry.kind === "store"
                        ? await entry.row.get(ctx)
                        : entry.kind === "add"
                          ? await add(ctx, entry.add, current)
                          : await choose(pi, ctx, section, entry);
            } catch (error) {
                outcome = texts().failed(escapeLine(error instanceof Error ? error.message : String(error)));
                ctx.ui.notify(outcome, "error");
            }
            if (typeof outcome === "object") {
                away();
                outcome.leave();
                return;
            }
            said = outcome;
            if (outcome !== undefined) {
                if (section === "mcp") {
                    said = await apply(pi, ctx, live, outcome, entry.kind === "server" ? entry.server.name : undefined);
                }
                // Something changed: back to the whole screen.
                found = undefined;
                inventory = undefined;
            }
        } finally {
            away();
        }
    }
}
