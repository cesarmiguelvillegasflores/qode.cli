import { getKeybindings } from "@earendil-works/pi-tui";
import type { Keybinding, KeybindingsManager, KeyId } from "@earendil-works/pi-tui";
import { createTexts } from "./language.ts";

// Opens the command menu (`commands` extension); the start screen announces it.
export const COMMANDS_SHORTCUT = "ctrl+p" satisfies KeyId;

// They open the shortcuts panel (`shortcuts` extension); the command menu announces them.
export const SHORTCUTS_KEYS: readonly KeyId[] = ["ctrl+k", "f1"];

// Opens the help with null (`help` extension). Pi does not use it, but on old terminals it
// arrives the same as Backspace: see help/key.ts.
export const HELP_SHORTCUT = "ctrl+h" satisfies KeyId;

// They raise and lower the reasoning level (`reasoning` extension).
export const MORE_THINKING_KEY = "shift+up" satisfies KeyId;
export const LESS_THINKING_KEY = "shift+down" satisfies KeyId;
export const THINKING_KEYS: readonly KeyId[] = [
    MORE_THINKING_KEY,
    LESS_THINKING_KEY,
];

// Moves to the next mode: plan, manual or auto (`modes` extension).
export const MODE_KEY = "shift+tab" satisfies KeyId;

// Opens the uncommitted changes (`changes` extension). Pi only uses it inside /resume, to
// rename.
export const CHANGES_KEY = "ctrl+r" satisfies KeyId;

// Inside the changes, asks null to explain the chosen file.
export const NULL_KEY = "ctrl+n" satisfies KeyId;

// There too, changes what the files are compared with, and marks them as reviewed.
export const COMPARE_KEY = "ctrl+t" satisfies KeyId;
export const REVIEWED_KEY = "alt+v" satisfies KeyId;

// There too, opens it in the user's editor (`editor` extension).
export const EDITOR_KEY = "ctrl+e" satisfies KeyId;

// Gives the keyboard to the changes panel on the right (`sidebar` extension).
export const CHANGES_PANEL_KEY = "alt+a" satisfies KeyId;

// Opens the project's sessions (`sessions` extension).
export const SESSIONS_KEY = "alt+r" satisfies KeyId;

// Opens the subagents' screen (`subagents` extension).
export const AGENTS_KEY = "alt+w" satisfies KeyId;

// Opens the background processes (`processes` extension). Alt+P is pi's on WSL.
export const PROCESSES_KEY = "alt+s" satisfies KeyId;

// Starts and ends the voice dictation (`voice` extension).
export const VOICE_KEY = "alt+m" satisfies KeyId;

// Opens the documentation (`handbook` extension).
export const DOCS_KEY = "alt+h" satisfies KeyId;

// Opens the skills, MCP servers and extensions (`addons` extension).
export const ADDONS_KEY = "alt+e" satisfies KeyId;

// Opens lazygit (`lazygit` extension), from the changes too.
export const LAZYGIT_KEY = "alt+g" satisfies KeyId;

// Pi's factory keys that qode removes from their actions: because it uses them itself or
// because it changes them for others, which pi then announces in its menus.
const CHANGED: [action: string, key: KeyId, newOnes: readonly KeyId[]][] = [
    ["app.model.cycleForward", COMMANDS_SHORTCUT, []],
    ["tui.editor.deleteToLineEnd", "ctrl+k", []],
    ["app.thinking.cycle", MODE_KEY, THINKING_KEYS],
];

// Applies those changes, so the shortcuts panel does not announce a key twice or one that no
// longer works. Only in memory: keybindings.json is not touched, and if the user also gave the
// action another key, it keeps it. Must be called on each key, before reading them: /reload
// reads keybindings.json again after session_start.
export function releaseKeys(keys: KeybindingsManager) {
    for (const [action, key, newOnes] of CHANGED) {
        const currentOnes = keys.getKeys(action as Keybinding);
        const freeItems = currentOnes.filter((current) => current.toLowerCase() !== key);
        if (freeItems.length < currentOnes.length) {
            keys.setUserBindings({ ...keys.getUserBindings(), [action]: [...freeItems, ...newOnes] });
        }
    }
}

const ARROWS = { up: "↑", down: "↓", left: "←", right: "→", escape: "esc" };

// The keys that change name with the language. The rest (ctrl, alt, tab…) are called the same.
const names = createTexts<Record<string, string>>({
    en: { ...ARROWS, pageup: "pgup", pagedown: "pgdn", delete: "del" },
    es: {
        ...ARROWS,
        pageup: "repág",
        pagedown: "avpág",
        home: "inicio",
        end: "fin",
        delete: "supr",
        backspace: "retroceso",
        space: "espacio",
    },
});

// How a pi key is shown: "ctrl+left" is "ctrl+←".
export function keyName(key: string) {
    return key
        .split("+")
        .map((part) => names()[part.toLowerCase()] ?? part)
        .join("+");
}

// The keys of a pi action, which the user can change in keybindings.json.
export function actionKeys(action: string) {
    return getKeybindings().getKeys(action as Keybinding);
}
