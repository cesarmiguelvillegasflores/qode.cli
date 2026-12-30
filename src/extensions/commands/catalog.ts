import { fuzzyFilter } from "@earendil-works/pi-tui";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import {
    HELP_SHORTCUT,
    SHORTCUTS_KEYS,
    THINKING_KEYS,
    CHANGES_KEY,
    LAZYGIT_KEY,
    MODE_KEY,
    CHANGES_PANEL_KEY,
    PROCESSES_KEY,
    SESSIONS_KEY,
    AGENTS_KEY,
    DOCS_KEY,
    ADDONS_KEY,
    VOICE_KEY,
} from "../../shared/shortcuts.ts";
import type { Item } from "../../shared/rows.ts";
import { escapeLine } from "../../shared/text.ts";
import { texts } from "./texts.ts";
import type { KnownCommand, GroupId } from "./texts.ts";

export type Origin = "extension" | "prompt" | "skill";

// The detail is the typed command or its description.
export interface Command extends Item {
    // Without the leading slash, as it is run.
    name: string;
    // Pi's action that does the same with a key.
    action?: string;
    // qode's fixed keys that do the same.
    keys?: readonly string[];
}

interface Known {
    // Its title is in texts.ts.
    name: KnownCommand;
    action?: string;
    keys?: readonly string[];
}

// Pi's and qode's commands, in the order they are shown.
const KNOWN: [group: GroupId, commands: Known[]][] = [
    [
        "suggested",
        [
            { name: "model", action: "app.model.select" },
            { name: "new", action: "app.session.new" },
            { name: "clear" },
            { name: "mode", keys: [MODE_KEY] },
            { name: "permissions" },
            { name: "qode:workflow" },
            { name: "qode:work" },
            { name: "qode:agents", keys: [AGENTS_KEY] },
            { name: "qode:review" },
            { name: "qode:profiles" },
            { name: "qode:changes", keys: [CHANGES_KEY] },
            { name: "qode:changes-panel", keys: [CHANGES_PANEL_KEY] },
            { name: "qode:processes", keys: [PROCESSES_KEY] },
            { name: "lazygit", keys: [LAZYGIT_KEY] },
            { name: "editor" },
            { name: "qode:sessions", keys: [SESSIONS_KEY] },
            { name: "resume", action: "app.session.resume" },
            { name: "theme" },
            { name: "language" },
            { name: "qode:sound" },
            { name: "qode:browser" },
            { name: "qode:voice", keys: [VOICE_KEY] },
            { name: "qode:docs", keys: [DOCS_KEY] },
            { name: "qode:skills", keys: [ADDONS_KEY] },
            { name: "qode:mcp" },
            { name: "qode:plugins" },
            { name: "settings" },
        ],
    ],
    [
        "session",
        [
            { name: "tree", action: "app.session.tree" },
            { name: "fork", action: "app.session.fork" },
            { name: "clone" },
            { name: "compact" },
            { name: "name" },
            { name: "session" },
            { name: "copy", action: "app.message.copy" },
            { name: "export" },
            { name: "import" },
            { name: "share" },
        ],
    ],
    [
        "model",
        [
            { name: "thinking", keys: THINKING_KEYS },
            { name: "scoped-models" },
            { name: "login" },
            { name: "logout" },
        ],
    ],
    [
        "system",
        [
            { name: "help", keys: [HELP_SHORTCUT] },
            { name: "welcome" },
            { name: "hotkeys", keys: SHORTCUTS_KEYS },
            { name: "changelog" },
            { name: "trust" },
            { name: "bug" },
            { name: "reload" },
            { name: "quit", action: "app.exit" },
        ],
    ],
];

// "others" holds a pi command qode does not know yet: a new version may add it.
const ORDER: GroupId[] = [
    ...KNOWN.map(([group]) => group),
    "others",
    "extension",
    "prompt",
    "skill",
];

const ENTRY_CARDS = new Map<string, Known & { group: GroupId; order: number }>(
    KNOWN.flatMap(([group, commands]) =>
        commands.map((known, order) => [known.name, { ...known, group, order }] as const),
    ),
);

// `pi.getCommands()` does not include pi's own commands (/model, /new…), so the editor's
// autocomplete is asked for the same it shows when typing "/". `origins` does come from there,
// and says which group each of the others goes in.
export async function readCommands(
    provider: AutocompleteProvider,
    origins: Map<string, Origin>,
): Promise<Command[]> {
    const { groups, titles } = texts();
    const suggestions = await provider.getSuggestions(["/"], 0, 1, {
        signal: new AbortController().signal,
    });
    const commands = (suggestions?.items ?? []).map(({ value, description }) => {
        const entryCard = ENTRY_CARDS.get(value);
        const origin = origins.get(value);
        const group: GroupId = entryCard?.group ?? origin ?? "others";
        const command: Command = entryCard
            ? {
                  name: value,
                  group: groups[group],
                  title: titles[entryCard.name],
                  detail: `/${value}`,
                  ...(entryCard.action !== undefined && { action: entryCard.action }),
                  ...(entryCard.keys !== undefined && { keys: entryCard.keys }),
              }
            : {
                  name: value,
                  group: groups[group],
                  title: escapeLine(
                      origin === "skill" ? value.replace(/^skill:/, "") : `/${value}`,
                  ),
                  detail: escapeLine((description ?? "").replace(/\s+/g, " ").trim()),
              };
        return { command, position: ORDER.indexOf(group), order: entryCard?.order ?? 0 };
    });
    return commands
        .sort((a, b) => a.position - b.position || a.order - b.order)
        .map(({ command }) => command);
}

// Searches by title and by command, with or without the slash.
export function filterCommands(commands: Command[], search: string) {
    const text = search.trim().replace(/^\//, "");
    return text === ""
        ? commands
        : fuzzyFilter(commands, text, ({ name, title }) => `${title} ${name}`);
}
