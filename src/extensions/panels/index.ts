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
import { QUESTION_VIEW } from "../../shared/question.ts";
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
// For those that show conversations.
const WIDE_WIDTH = 102;

const isWide = (menu: Component) =>
    menu instanceof SessionSelectorComponent ||
    menu instanceof TreeSelectorComponent ||
    menu instanceof UserMessageSelectorComponent;

const isQuestion = (menu: Component): menu is Container =>
    menu instanceof ExtensionSelectorComponent ||
    menu instanceof ExtensionInputComponent ||
    menu instanceof ExtensionEditorComponent ||
    QUESTION_VIEW in menu;

// What is left visible of the conversation above a question, with the top bar.
const ROWS_ON_TOP = 4;

// The rows left for a question: the rest of what is below stays visible.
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

// Pi's menus and those of other extensions (/settings, /model, /theme…) in a centered panel
// like the commands one, instead of in the editor's place. The panel has a border of the
// editor's color.
export function panels(pi: ExtensionAPI) {
    let undo = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // Outside the panels' border the conversation is seen.
        makeTransparent(tui);
        const container = findContainer(tui);
        if (!container) {
            return;
        }
        const open = (menu: Component, editor: EditorComponent) => {
            // What is asked while the agent works, like permissions, stays below: the panel
            // would cover the change about to be approved.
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
                // The /reload notice is just a container.
                getsClosed: menu.constructor !== Container,
                topic: () => ctx.ui.theme,
                border: (text) => editor.borderColor?.(text) ?? text,
                terminalRows: () => tui.terminal.rows,
            });
            const width = isWide(menu) ? WIDE_WIDTH : WIDTH;
            // Where the panel ends up, so the help can stand beside it. Pi knows it after
            // drawing it.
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
                // During a help lesson, null goes to its left.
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
