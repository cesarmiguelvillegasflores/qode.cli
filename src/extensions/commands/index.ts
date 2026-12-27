import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { AutocompleteProvider, EditorComponent, OverlayBounds, OverlayHandle } from "@earendil-works/pi-tui";
import { COMMANDS_SHORTCUT, releaseKeys, actionKeys } from "../../shared/shortcuts.ts";
import { COMMAND_EVENT } from "../../shared/command.ts";
import type { CommandNotice } from "../../shared/command.ts";
import { scrollX } from "../../shared/side.ts";
import { MENU_WIDTH, Menu } from "../../shared/menu.ts";
import type { Action } from "../../shared/menu.ts";
import { focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ZonesNotice, Zone } from "../../shared/zones.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { filterCommands, readCommands } from "./catalog.ts";
import type { Command } from "./catalog.ts";
import { execute, write } from "../../shared/run.ts";
import { texts } from "./texts.ts";

interface Selection {
    command: Command;
    action: Action;
}

// Command menu with Ctrl+P. Pi reserves that key to switch models and discards the
// `registerShortcut()` calls that use it, so it is read before it reaches the editor.
export function commands(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        let provider: AutocompleteProvider | undefined;
        let isOpen = false;

        // Pi calls this function again when the list of commands changes.
        ctx.ui.addAutocompleteProvider((current) => (provider = current));

        ctx.ui.onTerminalInput((data) => {
            releaseKeys(getKeybindings());
            if (isKeyRelease(data) || !matchesKey(data, COMMANDS_SHORTCUT)) {
                return undefined;
            }
            // In pi's selectors the key keeps its function.
            const editor = focusedComponent(getTui(ctx));
            if (!isEditor(editor)) {
                return undefined;
            }
            if (!isOpen && provider && !isKeyRepeat(data)) {
                isOpen = true;
                open(ctx, provider, editor)
                    .catch((error: unknown) => {
                        ctx.ui.notify(
                            texts().failure(error instanceof Error ? error.message : String(error)),
                            "error",
                        );
                    })
                    .finally(() => (isOpen = false));
            }
            return { consume: true };
        });

        async function open(
            ctx: ExtensionContext,
            provider: AutocompleteProvider,
            editor: EditorComponent,
        ) {
            const list = await readCommands(
                provider,
                new Map(pi.getCommands().map(({ name, source }) => [name, source])),
            );
            let redraw = () => {};
            let handle: OverlayHandle | undefined;
            let isClosed = false;
            let notifiedOnes = "";
            const announce = (zones: Zone[]) => {
                const settingKey = zonesKey(zones);
                if (settingKey !== notifiedOnes) {
                    notifiedOnes = settingKey;
                    pi.events.emit(ZONES_EVENT, { origin: "menu", zones } satisfies ZonesNotice);
                }
            };
            const selectionMade = await ctx.ui.custom<Selection | undefined>(
                (tui, theme, _keys, terminate) => {
                    redraw = () => tui.requestRender();
                    // Outside the menu's border the conversation is seen.
                    makeTransparent(tui);
                    return new Menu({
                        id: "comandos",
                        items: list,
                        filter: filterCommands,
                        keysOf: ({ keys, action }) =>
                            keys ?? (action ? actionKeys(action) : []),
                        texts: texts(),
                        shortcuts: [COMMANDS_SHORTCUT],
                        theme,
                        terminalRows: () => tui.terminal.rows,
                        border: (text) => editor.borderColor?.(text) ?? text,
                        onChoose: (command, action) => terminate({ command, action }),
                        close: () => terminate(undefined),
                        // Where the panel and each command are, for the help. Pi computes where
                        // the panel ends up after drawing it.
                        onDraw: (rows) =>
                            queueMicrotask(() => {
                                const box = handle?.getBounds();
                                if (box && !isClosed) {
                                    announce(menuZones(box, rows));
                                }
                            }),
                    });
                },
                {
                    overlay: true,
                    overlayOptions: {
                        anchor: "center",
                        width: MENU_WIDTH,
                        visible: noQuestions(getTui(ctx)),
                        // During a help lesson, null goes to its left.
                        offsetX: scrollX(MENU_WIDTH, getTui(ctx).terminal.columns),
                    },
                    onHandle: (added) => (handle = added),
                },
            );
            isClosed = true;
            announce([]);
            // The command may take a while (/compact): the menu can already be reopened.
            isOpen = false;
            // Changing the editor's text does not redraw it.
            try {
                if (selectionMade?.action === "confirm") {
                    pi.events.emit(COMMAND_EVENT, { name: selectionMade.command.name } satisfies CommandNotice);
                    await execute(editor, selectionMade.command.name);
                } else if (selectionMade) {
                    write(editor, selectionMade.command.name);
                }
            } finally {
                redraw();
            }
        }
    });
}

// The whole panel and a zone for each visible command, which the help can point at. `row`
// counts from the panel's top border. The chosen one goes first: whoever looks for "the first
// command starting with…" points at that one if it matches.
export function menuZones(
    box: OverlayBounds,
    rows: { row: number; item: Command; picked: boolean }[],
): Zone[] {
    const sorted = [...rows.filter(({ picked }) => picked), ...rows.filter(({ picked }) => !picked)];
    return [
        { id: "menu", row: box.row, col: box.col, width: box.width, height: box.height },
        ...sorted.map(({ row, item }) => ({
            id: `command:${item.name}`,
            row: box.row + row,
            col: box.col + 1,
            width: box.width - 2,
            height: 1,
            // Over the panel's sides, without covering the rows around.
            border: "arrows" as const,
        })),
    ];
}
