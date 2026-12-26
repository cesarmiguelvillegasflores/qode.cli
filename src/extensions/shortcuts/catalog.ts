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
    AGENTS_KEY,
    DOCS_KEY,
    ADDONS_KEY,
    VOICE_KEY,
    MORE_THINKING_KEY,
    LESS_THINKING_KEY,
    keyName,
} from "../../shared/shortcuts.ts";
import type { Item } from "../../shared/rows.ts";
import { texts } from "./texts.ts";
import type { ShortcutId, GroupId } from "./texts.ts";

export interface Shortcut extends Item {
    // As pi writes them.
    keys: readonly string[];
    // It is not a key, but a text the message starts with.
    writing?: string;
}

interface Known {
    // Its title is in texts.ts.
    id: ShortcutId;
    // Pi's action, whose keys the user can change, qode's fixed keys or the text the message
    // starts with.
    keys: { action: string } | { fixed: readonly string[] } | { writing: string };
    // Only when pi takes the full screen: in the other mode, the terminal handles scrolling.
    fullScreen?: boolean;
}

const byAction = (id: ShortcutId, action: string): Known => ({ id, keys: { action } });
const fixed = (id: ShortcutId, ...fixedOnes: string[]): Known => ({ id, keys: { fixed: fixedOnes } });
const atStart = (id: ShortcutId, writing: string): Known => ({ id, keys: { writing } });
const inFullscreen = (id: ShortcutId, action: string): Known => ({
    ...byAction(id, `tui.altScreen.${action}`),
    fullScreen: true,
});

// The shortcuts that work in the chat, in the order they are shown. Those inside each pi menu
// are shown by the menu itself.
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
            fixed("agents", AGENTS_KEY),
            fixed("lazygit", LAZYGIT_KEY),
            fixed("sessions", SESSIONS_KEY),
            fixed("voice", VOICE_KEY),
            fixed("docs", DOCS_KEY),
            fixed("addons", ADDONS_KEY),
            byAction("stop", "app.interrupt"),
            byAction("clear", "app.clear"),
            byAction("exit", "app.exit"),
            byAction("suspend", "app.suspend"),
            // Without a key until the user gives them one.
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
            // Without a key until the user gives it one of their own.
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

// `releaseKeys()` puts them on a pi action, but here they have their rows.
const unrepeated = (keys: readonly string[]) =>
    keys.filter((key) => !THINKING_KEYS.some((ownOne) => ownOne === key));

// The shortcuts in the current language and with the current keys. Those without any key do not
// come out.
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

// Searches by what it does and by the key, as seen or as pi writes it.
export function filterShortcuts(shortcuts: Shortcut[], search: string) {
    return search.trim() === ""
        ? shortcuts
        : fuzzyFilter(shortcuts, search, ({ title, keys }) =>
              [title, ...keys.map(keyName), ...keys].join(" "),
          );
}
