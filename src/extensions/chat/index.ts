import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Component, Container, EditorComponent, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { ACTIVITY_EVENT } from "../../shared/activity.ts";
import type { ActivityNotice } from "../../shared/activity.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { miniDrawing, strokeOf } from "../../shared/null/size.ts";
import { travel } from "../../shared/null/travel.ts";
import { paintWith } from "../../shared/roles.ts";
import { MINI_WIDTH } from "../../shared/pet.ts";
import {
    findContainer,
    findDocument,
    focusedComponent,
    isEditor,
    rowsBelowEditor,
    scrolledRowCount,
    getTui,
    noQuestions,
} from "../../shared/tui.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ChatNotice, NullNotice, ZonesNotice, ChatStatus, Zone } from "../../shared/zones.ts";
import { Animation } from "./animation.ts";
import { dressBorder } from "./border.ts";
import { setBox } from "./box.ts";
import { setFooterBar, removeFolderFromBorder } from "./footer.ts";
import { drawPose, paintPose } from "../../shared/null/poses.ts";
import { effectOf } from "./key.ts";
import { MINI_COL, ROWS_BESIDE_CHAT, objectFits, withNull, indentFor } from "./zone.ts";

// The bottom area: the chat, with full borders, and below it a line for the mode and the
// statuses of other extensions, with null in miniature to its left. When qode opens without a
// conversation it is hidden (the cover) until the user presses Enter; then null travels from
// the start card to its place.
export function chat(pi: ExtensionAPI) {
    let status: ChatStatus = "open";
    // null is not floating around the screen.
    let atHome = true;
    let redraw = () => {};
    let undo = () => {};
    let canAnimate = () => false;
    const animation = new Animation(
        () => redraw(),
        () => canAnimate(),
    );
    let open = (_withEnter: boolean) => {};
    // Its drawing in the start card, where it comes from.
    let inCard: Zone | undefined;

    pi.events.on(ZONES_EVENT, (data) => {
        const { origin, zones } = data as ZonesNotice;
        if (origin === "start") {
            inCard = zones.find(({ id }) => id === "mascot");
        }
    });
    pi.events.on(NULL_EVENT, (data) => {
        atHome = (data as NullNotice).place === "at-home";
        redraw();
    });

    pi.events.on(ACTIVITY_EVENT, (data) => animation.put((data as ActivityNotice).activity));

    function change(added: ChatStatus, withEnter = false) {
        status = added;
        pi.events.emit(CHAT_EVENT, { status, withEnter } satisfies ChatNotice);
        redraw();
    }

    pi.on("session_start", (event, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        const container = findContainer(tui);
        if (!container) {
            return;
        }
        redraw = () => tui.requestRender();
        const answers = noQuestions(tui);
        // While the agent waits for a reply, it is not working.
        canAnimate = () =>
            status === "open" && atHome && objectFits(tui.terminal.columns) && answers();
        const modeLabelWidth = setFooterBar(ctx);
        const removeZone = mount(tui, container, ctx, modeLabelWidth);
        let interruptTravel = () => {};
        undo = () => {
            interruptTravel();
            removeZone();
        };

        const isEmpty = !ctx.sessionManager.getEntries().some(({ type }) => type === "message");
        // What was typed while pi was starting cannot be hidden.
        const written = container.children.some((child) => isEditor(child) && child.getText() !== "");
        const withCover = event.reason === "startup" && isEmpty && !written;
        change(withCover ? "cover" : "open");
        if (!withCover) {
            return;
        }

        open = (withEnter) => {
            if (status !== "cover") {
                return;
            }
            const from = inCard && {
                ...inCard,
                row: inCard.row - scrolledRowCount(tui),
            };
            change("opening");
            // Without the card (it does not fit or scrolled away) or without room beside the
            // chat, null has nowhere to come from or go to.
            if (!from || from.row <= 0 || indentFor(tui.terminal.columns) === 0) {
                change("open", withEnter);
                return;
            }
            interruptTravel = travel({
                tui,
                topic: () => ctx.ui.theme,
                from,
                upTo: () => nullZone(tui),
                onArrive: () => change("open", withEnter),
            });
        };
        // Pi removes these listeners with the session.
        ctx.ui.onTerminalInput((data) => {
            // With a dialog open, the keys are its own.
            if (status !== "cover" || !isEditor(focusedComponent(tui))) {
                return undefined;
            }
            const effect = effectOf(data);
            if (effect !== "pass") {
                open(effect === "start");
            }
            return effect === "start" ? { consume: true } : undefined;
        });
    });

    // A message that was not typed here: `qode "a question"`.
    pi.on("input", () => open(false));
    pi.on("agent_start", () => open(false));

    pi.on("session_shutdown", () => {
        undo();
        undo = () => {};
        animation.close();
        canAnimate = () => false;
        open = () => {};
        redraw = () => {};
    });

    // Changes how the editor's container and what pi puts below it are drawn. It goes outside
    // whatever `panels` does with that container.
    function mount(
        tui: TUI,
        container: Container,
        ctx: ExtensionContext,
        modeLabelWidth: () => number,
    ) {
        const mini = miniDrawing(process.env);
        const stroke = strokeOf(process.env);
        const paint = (text: string) => paintWith(tui, ctx.ui.theme, "logo", text);
        const isSeen = () => status === "open" && atHome;
        const hidden = () => status === "cover";
        const indentOf = (width: number) =>
            indentFor(width, objectFits(width) ? animation.columnCount : 0);
        const remove: (() => void)[] = [];

        // null with what it carries, or still. While the object's space opens or closes, the
        // part that fits is seen.
        function nullRows(width: number): readonly string[] {
            if (!isSeen()) {
                return [];
            }
            const obj = objectFits(width) ? animation.columnCount : 0;
            const { activity } = animation;
            return activity && obj > 0
                ? paintPose(
                      drawPose(activity, animation.elapsed),
                      MINI_WIDTH + obj,
                      stroke,
                      paint,
                      (text) => ctx.ui.theme.fg("text", text),
                  )
                : mini.map((row) => paint(row) + " ".repeat(obj));
        }
        let notifiedOnes = "";

        function announceZones(width: number, height: number) {
            const indentation = indentOf(width);
            const underneath = rowsBelowEditor(tui, width) ?? 1;
            const rows = tui.terminal.rows;
            const common = { col: indentation, width: width - indentation };
            const modeWidth = Math.min(modeLabelWidth(), width - indentation);
            const zones: Zone[] = [
                { id: "editor", row: rows - underneath - height, ...common, height, border: "inside" },
                ...(indentation > 0 ? [nullZone(tui)] : []),
                // In the footer, which is the last row.
                ...(modeWidth > 0
                    ? [{ id: "mode", row: rows - 1, col: indentation, width: modeWidth, height: 1 }]
                    : []),
            ];
            const settingKey = zonesKey(zones);
            if (settingKey !== notifiedOnes) {
                notifiedOnes = settingKey;
                pi.events.emit(ZONES_EVENT, { origin: "chat", zones } satisfies ZonesNotice);
            }
        }

        function runIt(
            component: Component,
            // Which rows of null are its own and which line they start next to.
            chunk: (lines: readonly string[], width: number) => { rows: [number, number?]; from: number },
            onDraw?: (width: number, height: number) => void,
        ) {
            remove.push(
                wrapMethod(component, "render", (draw) => (width) => {
                    const indentation = indentOf(width);
                    const lines = draw(width - indentation);
                    onDraw?.(width, lines.length);
                    if (hidden()) {
                        // The same rows: on appearing, nothing moves.
                        return lines.map(() => "");
                    }
                    if (indentation === 0) {
                        return lines;
                    }
                    const { rows, from } = chunk(lines, width);
                    return withNull(lines, nullRows(width).slice(...rows), from, indentation);
                }),
                wrapMethod(component, "handleMouse", (handleEvent) => (event: TuiMouseEvent) => {
                    const indentation = indentOf(event.width);
                    return hidden() || event.x < indentation
                        ? undefined
                        : handleEvent({ ...event, x: event.x - indentation, width: event.width - indentation });
                }),
            );
        }

        runIt(
            container,
            (lines) => ({
                rows: [0, ROWS_BESIDE_CHAT],
                from: lines.length - ROWS_BESIDE_CHAT,
            }),
            announceZones,
        );
        const underneath = tui.children.slice(tui.children.indexOf(container) + 1);
        underneath.forEach((component, i) =>
            runIt(component, (_lines, width) => ({
                rows: [ROWS_BESIDE_CHAT],
                // Only the first line below the chat.
                from: -underneath.slice(0, i).reduce((n, other) => n + other.render(width).length, 0),
            })),
        );

        // What pi writes on startup (context, skills, notices) goes after the header and would
        // push the start card away: it is seen when the chat opens.
        for (const part of findDocument(tui)?.children.slice(1) ?? []) {
            remove.push(
                wrapMethod(part, "render", (draw) => (width) =>
                    hidden() ? [] : draw(width),
                ),
            );
        }

        // Pi's editor and any put later, like another extension's.
        const dressed = new Map<EditorComponent, () => void>();
        const dress = (component: Component) => {
            if (isEditor(component) && !dressed.has(component)) {
                const removeBorder = dressBorder(component, () => ctx.ui.theme);
                const removeBox = setBox(component);
                const restoreFolder = removeFolderFromBorder(component, ctx.cwd);
                dressed.set(component, () => {
                    restoreFolder();
                    removeBox();
                    removeBorder();
                });
            }
        };
        container.children.forEach(dress);
        remove.push(
            wrapMethod(container, "addChild", (append) => (component) => {
                dress(component);
                append(component);
            }),
        );

        return () => {
            for (const release of [...remove, ...dressed.values()]) {
                release();
            }
        };
    }
}

// Where the miniature is drawn: null leaves from there and returns there. If the footer has
// more than one line, it goes up with the chat.
function nullZone(tui: TUI): Zone {
    const underneath = rowsBelowEditor(tui, tui.terminal.columns) ?? 1;
    return {
        id: "null",
        row: tui.terminal.rows - underneath - ROWS_BESIDE_CHAT,
        col: MINI_COL,
        width: MINI_WIDTH,
        height: ROWS_BESIDE_CHAT + 1,
    };
}
