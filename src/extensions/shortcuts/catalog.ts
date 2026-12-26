import { fuzzyFilter } from "@earendil-works/pi-tui";
import {
    HELP_SHORTCUT,
    COMMANDS_SHORTCUT,
    SHORTCUTS_KEYS,
    THINKING_KEYS,
    CHANGES_KEY,
    LAZYGIT_KEY,
    MODE_KEY,
    CHANGES_PANEL_KEY,
    PROCESSES_KEY,
    SESSIONS_KEY,
    MORE_THINKING_KEY,
    LESS_THINKING_KEY,
    keyName,
} from "../../shared/shortcuts.ts";
import type { Item } from "../../shared/rows.ts";
import { texts } from "./texts.ts";
import type { ShortcutId, GroupId } from "./texts.ts";

export interface Shortcut extends Item {
    // Como las escribe Pi.
    keys: readonly string[];
    // No es una tecla, sino un texto con el que empieza el mensaje.
    writing?: string;
}

interface Known {
    // Su título está en textos.ts.
    id: ShortcutId;
    // La acción de Pi, cuyas teclas puede cambiar el usuario, las teclas fijas
    // de qode o el texto con el que empieza el mensaje.
    keys: { action: string } | { fixed: readonly string[] } | { writing: string };
    // Solo cuando Pi ocupa la pantalla completa: en el otro modo, de
    // desplazarse se encarga la terminal.
    fullScreen?: boolean;
}

const byAction = (id: ShortcutId, action: string): Known => ({ id, keys: { action } });
const fixed = (id: ShortcutId, ...fixedOnes: string[]): Known => ({ id, keys: { fixed: fixedOnes } });
const atStart = (id: ShortcutId, writing: string): Known => ({ id, keys: { writing } });
const inFullscreen = (id: ShortcutId, action: string): Known => ({
    ...byAction(id, `tui.altScreen.${action}`),
    fullScreen: true,
});

// Los atajos que funcionan en el chat, en el orden en que se muestran. Los de
// dentro de cada menú de Pi los enseña el propio menú.
const KNOWN: [group: GroupId, shortcuts: Known[]][] = [
    [
        "general",
        [
            fixed("commands", COMMANDS_SHORTCUT),
            fixed("shortcuts", ...SHORTCUTS_KEYS),
            fixed("help", HELP_SHORTCUT),
            fixed("mode", MODE_KEY),
            fixed("changes", CHANGES_KEY),
            fixed("changesPanel", CHANGES_PANEL_KEY),
            fixed("processes", PROCESSES_KEY),
            fixed("lazygit", LAZYGIT_KEY),
            fixed("sessions", SESSIONS_KEY),
            byAction("stop", "app.interrupt"),
            byAction("clear", "app.clear"),
            byAction("exit", "app.exit"),
            byAction("suspend", "app.suspend"),
            // Sin tecla mientras el usuario no les ponga una.
            byAction("new", "app.session.new"),
            byAction("resume", "app.session.resume"),
            byAction("tree", "app.session.tree"),
            byAction("fork", "app.session.fork"),
        ],
    ],
    [
        "model",
        [
            byAction("chooseModel", "app.model.select"),
            byAction("nextModel", "app.model.cycleForward"),
            byAction("previousModel", "app.model.cycleBackward"),
            fixed("moreThinking", MORE_THINKING_KEY),
            fixed("lessThinking", LESS_THINKING_KEY),
            // Sin tecla mientras el usuario no le ponga una suya.
            byAction("reasoning", "app.thinking.cycle"),
        ],
    ],
    [
        "conversation",
        [
            byAction("viewThinking", "app.thinking.toggle"),
            byAction("viewTools", "app.tools.expand"),
            byAction("copy", "app.message.copy"),
            inFullscreen("find", "search"),
            inFullscreen("pageUp", "pageUp"),
            inFullscreen("pageDown", "pageDown"),
            inFullscreen("previousMessage", "previousPrompt"),
            inFullscreen("nextMessage", "nextPrompt"),
            inFullscreen("beginning", "top"),
            inFullscreen("end", "bottom"),
        ],
    ],
    [
        "write",
        [
            byAction("send", "tui.input.submit"),
            byAction("line", "tui.input.newLine"),
            byAction("enqueue", "app.message.followUp"),
            byAction("restoreQueue", "app.message.dequeue"),
            atStart("command", "/"),
            atStart("bash", "!"),
            atStart("bashWithoutContext", "!!"),
            byAction("complete", "tui.input.tab"),
            byAction("paste", "app.clipboard.pasteImage"),
            byAction("externalEditor", "app.editor.external"),
            byAction("undo", "tui.editor.undo"),
            byAction("eraseWordBefore", "tui.editor.deleteWordBackward"),
            byAction("eraseWordAfter", "tui.editor.deleteWordForward"),
            byAction("eraseToStart", "tui.editor.deleteToLineStart"),
            byAction("eraseToEnd", "tui.editor.deleteToLineEnd"),
            byAction("reinsert", "tui.editor.yank"),
            byAction("reinsertPrevious", "tui.editor.yankPop"),
        ],
    ],
    [
        "cursor",
        [
            byAction("up", "tui.editor.cursorUp"),
            byAction("down", "tui.editor.cursorDown"),
            byAction("left", "tui.editor.cursorLeft"),
            byAction("right", "tui.editor.cursorRight"),
            byAction("wordBefore", "tui.editor.cursorWordLeft"),
            byAction("wordAfter", "tui.editor.cursorWordRight"),
            byAction("lineStart", "tui.editor.cursorLineStart"),
            byAction("lineEnd", "tui.editor.cursorLineEnd"),
            byAction("skipForward", "tui.editor.jumpForward"),
            byAction("skipBack", "tui.editor.jumpBackward"),
        ],
    ],
];

// `liberarTeclas()` las pone en una acción de Pi, pero aquí tienen sus filas.
const unrepeated = (keys: readonly string[]) =>
    keys.filter((key) => !THINKING_KEYS.some((ownOne) => ownOne === key));

// Los atajos en el idioma actual y con las teclas actuales. Los que no tienen
// ninguna tecla no salen.
export function readShortcuts(
    keysOf: (action: string) => readonly string[],
    fullScreen: boolean,
): Shortcut[] {
    const { groups, titles } = texts();
    return KNOWN.flatMap(([group, shortcuts]) =>
        shortcuts
            .filter((shortcut) => fullScreen || !shortcut.fullScreen)
            .map(({ id, keys }) => ({
                group: groups[group],
                title: titles[id],
                ...("writing" in keys
                    ? { keys: [keys.writing], writing: keys.writing }
                    : { keys: "fixed" in keys ? keys.fixed : unrepeated(keysOf(keys.action)) }),
            })),
    ).filter(({ keys }) => keys.length > 0);
}

// Busca por lo que hace y por la tecla, como se ve o como la escribe Pi.
export function filterShortcuts(shortcuts: Shortcut[], search: string) {
    return search.trim() === ""
        ? shortcuts
        : fuzzyFilter(shortcuts, search, ({ title, keys }) =>
              [title, ...keys.map(keyName), ...keys].join(" "),
          );
}
