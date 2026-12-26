import {
    ExtensionEditorComponent,
    ExtensionInputComponent,
    ExtensionSelectorComponent,
    ModelSelectorComponent,
    SessionSelectorComponent,
    SettingsSelectorComponent,
    TreeSelectorComponent,
    UserMessageSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";
import { scrollX } from "../../shared/side.ts";
import { findContainer, findDocument, getTui } from "../../shared/tui.ts";
import { ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ZonesNotice, Zone } from "../../shared/zones.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { redirect } from "./container.ts";
import { Panel } from "./panel.ts";
import { clamp } from "./question.ts";
import { texts } from "./texts.ts";

const WIDTH = 78;
// Para los que muestran conversaciones.
const WIDE_WIDTH = 102;

const isWide = (menu: Component) =>
    menu instanceof SessionSelectorComponent ||
    menu instanceof TreeSelectorComponent ||
    menu instanceof UserMessageSelectorComponent;

const isQuestion = (menu: Component): menu is Container =>
    menu instanceof ExtensionSelectorComponent ||
    menu instanceof ExtensionInputComponent ||
    menu instanceof ExtensionEditorComponent;

// Lo que se deja ver de la conversación encima de una pregunta, con la barra de arriba.
const ROWS_ON_TOP = 4;

// Las filas que quedan para una pregunta: lo demás de abajo se sigue viendo.
function heightForAsking(tui: TUI, container: Container) {
    const document = findDocument(tui);
    const { rows, columns } = tui.terminal;
    const takenOnes = tui.children
        .filter((child) => child !== container && child !== document)
        .reduce((total, child) => total + child.render(columns).length, 0);
    return Math.max(1, rows - takenOnes - ROWS_ON_TOP);
}

function titleOf(menu: Component) {
    if (menu instanceof SettingsSelectorComponent) {
        return texts().settings;
    }
    return menu instanceof ModelSelectorComponent ? texts().changeModel : undefined;
}

// Los menús de Pi y de las demás extensiones (/settings, /model, /theme…) en
// un panel centrado como el de comandos, en vez de en el sitio del editor. El
// panel lleva el borde del color del editor.
export function panels(pi: ExtensionAPI) {
    let undo = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // Fuera del borde de los paneles se ve la conversación.
        makeTransparent(tui);
        const container = findContainer(tui);
        if (!container) {
            return;
        }
        const open = (menu: Component, editor: EditorComponent) => {
            // Lo que se pregunta mientras el agente trabaja, como los permisos,
            // se queda abajo: el panel taparía el cambio que se va a aprobar.
            if (isQuestion(menu) && !ctx.isIdle()) {
                clamp(menu, {
                    height: () => heightForAsking(tui, container),
                    topic: () => ctx.ui.theme,
                });
                return undefined;
            }
            const panel = new Panel({
                menu,
                title: titleOf(menu),
                // El aviso de /reload es un contenedor sin más.
                getsClosed: menu.constructor !== Container,
                topic: () => ctx.ui.theme,
                border: (text) => editor.borderColor?.(text) ?? text,
                terminalRows: () => tui.terminal.rows,
            });
            const width = isWide(menu) ? WIDE_WIDTH : WIDTH;
            // Dónde queda el panel, para que la ayuda se ponga a su lado. Pi
            // lo sabe después de dibujarlo.
            let isClosed = false;
            let notified = "";
            const announce = (zones: Zone[]) => {
                const settingKey = zonesKey(zones);
                if (settingKey !== notified) {
                    notified = settingKey;
                    pi.events.emit(ZONES_EVENT, { origin: "menu", zones } satisfies ZonesNotice);
                }
            };
            const draw = panel.render.bind(panel);
            panel.render = (drawingWidth: number) => {
                const lines = draw(drawingWidth);
                queueMicrotask(() => {
                    const box = overlay.getBounds();
                    if (box && !isClosed) {
                        announce([{ id: "menu", row: box.row, col: box.col, width: box.width, height: box.height }]);
                    }
                });
                return lines;
            };
            const overlay = tui.showOverlay(panel, {
                anchor: "center",
                width: width,
                // Durante una lección de la ayuda, null va a su izquierda.
                offsetX: scrollX(width, tui.terminal.columns),
                nonCapturing: true,
            });
            return () => {
                isClosed = true;
                overlay.hide();
                announce([]);
            };
        };
        undo = redirect(container, open);
    });

    pi.on("session_shutdown", () => {
        undo();
        undo = () => {};
    });
}
