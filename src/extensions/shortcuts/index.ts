import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import { SHORTCUTS_KEYS, releaseKeys, actionKeys } from "../../shared/shortcuts.ts";
import { scrollX } from "../../shared/side.ts";
import { MENU_WIDTH, Menu } from "../../shared/menu.ts";
import { focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { filterShortcuts, readShortcuts } from "./catalog.ts";
import type { Shortcut } from "./catalog.ts";
import { execute } from "./run.ts";
import { handleCommand } from "./send.ts";
import { texts } from "./texts.ts";

// A panel with the keyboard shortcuts, with Ctrl+K, F1 or /hotkeys; Enter runs the chosen one.
// It replaces the list pi writes in the conversation, which is only in English.
export function shortcuts(pi: ExtensionAPI) {
    let undo = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        let isOpen = false;

        function open() {
            const editor = focusedComponent(tui);
            if (isOpen || !isEditor(editor)) {
                return;
            }
            isOpen = true;
            choose(ctx, tui, editor)
                .then((shortcut) => {
                    // Before running it: it may be the one that opens this panel.
                    isOpen = false;
                    if (shortcut) {
                        execute(shortcut, tui, editor);
                    }
                })
                .catch((error: unknown) => {
                    isOpen = false;
                    ctx.ui.notify(
                        texts().failure(error instanceof Error ? error.message : String(error)),
                        "error",
                    );
                });
        }

        const { watch, undo: release } = handleCommand("/hotkeys", open);
        undo = release;

        // Ctrl+K is pi's, which would warn of the conflict with `registerShortcut()`.
        ctx.ui.onTerminalInput((data) => {
            releaseKeys(getKeybindings());
            const editor = focusedComponent(tui);
            // In pi's menus the key keeps its function.
            if (!isEditor(editor)) {
                return undefined;
            }
            watch(editor);
            if (isKeyRelease(data) || !SHORTCUTS_KEYS.some((key) => matchesKey(data, key))) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                open();
            }
            return { consume: true };
        });
    });

    pi.on("session_shutdown", () => {
        undo();
        undo = () => {};
    });
}

function choose(ctx: ExtensionContext, tui: TUI, editor: EditorComponent) {
    // Outside the panel's border the conversation is seen.
    makeTransparent(tui);
    return ctx.ui.custom<Shortcut | undefined>(
        (_tui, theme, _keys, terminate) =>
            new Menu({
                id: "atajos",
                items: readShortcuts(actionKeys, tui.mode === "fullscreen"),
                filter: filterShortcuts,
                keysOf: ({ keys }) => keys,
                texts: texts().menu,
                shortcuts: SHORTCUTS_KEYS,
                theme,
                terminalRows: () => tui.terminal.rows,
                border: (text) => editor.borderColor?.(text) ?? text,
                // Tab does nothing: a shortcut takes no arguments.
                onChoose: (shortcut, action) => {
                    if (action === "confirm") {
                        terminate(shortcut);
                    }
                },
                close: () => terminate(undefined),
            }),
        {
            overlay: true,
            overlayOptions: {
                anchor: "center",
                width: MENU_WIDTH,
                visible: noQuestions(tui),
                // During a help lesson, null goes to its left.
                offsetX: scrollX(MENU_WIDTH, tui.terminal.columns),
            },
        },
    );
}
