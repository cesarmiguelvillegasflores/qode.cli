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
} from "../../shared/shortcuts.ts";
import type { Item } from "../../shared/rows.ts";
import { escapeLine } from "../../shared/text.ts";
import { texts } from "./texts.ts";
import type { KnownCommand, GroupId } from "./texts.ts";

export type Origin = "extension" | "prompt" | "skill";

// El detalle es el comando escrito o su descripción.
export interface Command extends Item {
    // Sin la barra inicial, tal como se ejecuta.
    name: string;
    // La acción de Pi que hace lo mismo con una tecla.
    action?: string;
    // Las teclas fijas de qode que hacen lo mismo.
    keys?: readonly string[];
}

interface Known {
    // Su título está en textos.ts.
    name: KnownCommand;
    action?: string;
    keys?: readonly string[];
}

// Los comandos de Pi y de qode, en el orden en que se muestran.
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
            { name: "qode:changes", keys: [CHANGES_KEY] },
            { name: "qode:changes-panel", keys: [CHANGES_PANEL_KEY] },
            { name: "qode:processes", keys: [PROCESSES_KEY] },
            { name: "lazygit", keys: [LAZYGIT_KEY] },
            { name: "editor" },
            { name: "qode:sessions", keys: [SESSIONS_KEY] },
            { name: "resume", action: "app.session.resume" },
            { name: "theme" },
            { name: "language" },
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

// En «otros» va un comando de Pi que qode aún no conoce: una versión nueva
// puede añadirlo.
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

// `pi.getCommands()` no incluye los comandos propios de Pi (/model, /new…), así
// que se pide al autocompletado del editor lo mismo que muestra al escribir «/».
// `origenes` sí sale de ahí, y dice en qué grupo va cada uno de los demás.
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

// Busca por el título y por el comando, con o sin barra.
export function filterCommands(commands: Command[], search: string) {
    const text = search.trim().replace(/^\//, "");
    return text === ""
        ? commands
        : fuzzyFilter(commands, text, ({ name, title }) => `${title} ${name}`);
}
