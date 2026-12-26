import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { AddonsSection } from "../../shared/screens.ts";
import { escapeLine } from "../../shared/text.ts";
import { add, choose } from "./actions.ts";
import type { Outcome } from "./actions.ts";
import { details, entries } from "./entries.ts";
import type { Entry, Store } from "./entries.ts";
import { readInventory } from "./inventory.ts";
import type { Inventory } from "./inventory.ts";
import { browse } from "./screen.ts";
import { pluginShelf } from "./store/plugins.ts";
import { serverShelf } from "./store/servers.ts";
import type { Rows, Shelf } from "./store/shelf.ts";
import { skillShelf } from "./store/skills.ts";
import { texts } from "./texts.ts";

// The screens of skills, MCP servers and plugins: one for each, with what the user has and
// what can be got.

export const SECTIONS: readonly AddonsSection[] = ["skills", "mcp", "extensions"];

const SHELVES: Record<AddonsSection, Shelf> = { skills: skillShelf, mcp: serverShelf, extensions: pluginShelf };

function read(pi: ExtensionAPI, ctx: ExtensionContext) {
    return readInventory({
        cwd: ctx.cwd,
        agentDir: getAgentDir(),
        projectTrusted: ctx.isProjectTrusted(),
        commands: pi.getCommands(),
        tools: pi.getAllTools(),
        registered: pi.getMcpServers(),
    });
}

// Until the user closes it or leaves it for something else.
export async function openHub(pi: ExtensionAPI, ctx: ExtensionContext, first: AddonsSection) {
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
            inventory = await read(pi, ctx);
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
        const chosen = await browse<Entry>(ctx, {
            title: t.title,
            tabs: { labels: SECTIONS.map((each) => t.tabs[each]), current: SECTIONS.indexOf(section) },
            items: entries(section, current, store()),
            markdown: (entry) => details(entry, current),
            texts: t,
            picked,
            note: said,
            later: found ? undefined : shelf.popular?.().then((more) => more && entries(section, current, store())),
        });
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
            outcome.leave();
            return;
        }
        said = outcome;
        if (outcome !== undefined) {
            // Something changed: back to the whole screen.
            found = undefined;
            inventory = undefined;
        }
    }
}
