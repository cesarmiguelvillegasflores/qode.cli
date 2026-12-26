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

// Menú de comandos con Ctrl+P. Pi reserva esa tecla para cambiar de modelo y
// descarta los `registerShortcut()` que la usan, así que se lee antes de que
// llegue al editor.
export function commands(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        let provider: AutocompleteProvider | undefined;
        let isOpen = false;

        // Pi vuelve a llamar a esta función cuando cambia la lista de comandos.
        ctx.ui.addAutocompleteProvider((current) => (provider = current));

        ctx.ui.onTerminalInput((data) => {
            releaseKeys(getKeybindings());
            if (isKeyRelease(data) || !matchesKey(data, COMMANDS_SHORTCUT)) {
                return undefined;
            }
            // En los selectores de Pi la tecla conserva su función.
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
                    // Fuera del borde del menú se ve la conversación.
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
                        // Dónde está el panel y cada comando, para la ayuda. Pi
                        // calcula dónde queda el panel después de dibujarlo.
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
                        // Durante una lección de la ayuda, null va a su izquierda.
                        offsetX: scrollX(MENU_WIDTH, getTui(ctx).terminal.columns),
                    },
                    onHandle: (added) => (handle = added),
                },
            );
            isClosed = true;
            announce([]);
            // El comando puede tardar (/compact): el menú ya se puede reabrir.
            isOpen = false;
            // Cambiar el texto del editor no lo redibuja.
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

// El panel entero y una zona por cada comando visible, que la ayuda puede
// señalar. `fila` cuenta desde el borde de arriba del panel. El elegido va
// primero: quien busca «el primer comando que empieza por…» señala ese si
// coincide.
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
            // Sobre los lados del panel, sin tapar las filas de alrededor.
            border: "arrows" as const,
        })),
    ];
}
