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
import { drawPose, paintPose } from "./poses.ts";
import { effectOf } from "./key.ts";
import { MINI_COL, ROWS_BESIDE_CHAT, objectFits, withNull, indentFor } from "./zone.ts";

// La zona de abajo: el chat, con bordes completos, y debajo una línea para el
// modo y los estados de otras extensiones, con null en miniatura a su izquierda.
// Al abrir qode sin conversación está escondida (la portada) hasta que el usuario
// pulsa Enter; entonces null viaja desde la tarjeta del inicio hasta su sitio.
export function chat(pi: ExtensionAPI) {
    let status: ChatStatus = "open";
    // null no está flotando por la pantalla.
    let atHome = true;
    let redraw = () => {};
    let undo = () => {};
    let canAnimate = () => false;
    const animation = new Animation(
        () => redraw(),
        () => canAnimate(),
    );
    let open = (_withEnter: boolean) => {};
    // Su dibujo en la tarjeta del inicio, de donde sale.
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
        // Mientras el agente espera una respuesta, no está trabajando.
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
        // Lo que se escribió mientras Pi arrancaba no se puede esconder.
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
            // Sin la tarjeta (no cabe o se desplazó) o sin sitio junto al chat,
            // null no tiene de dónde salir o adónde ir.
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
        // Pi quita estos oyentes con la sesión.
        ctx.ui.onTerminalInput((data) => {
            // Con un diálogo abierto, las teclas son suyas.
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

    // Un mensaje que no se escribió aquí: `qode "una pregunta"`.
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

    // Cambia cómo se dibujan el contenedor del editor y lo que Pi pone debajo.
    // Va por fuera de lo que haga `paneles` con ese contenedor.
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

        // null con lo que lleva, o quieto. Mientras el sitio del objeto se abre o se
        // cierra, se ve la parte que cabe.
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
                // En el pie, que es la última fila.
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
            // Qué filas de null le tocan y junto a qué línea empiezan.
            chunk: (lines: readonly string[], width: number) => { rows: [number, number?]; from: number },
            onDraw?: (width: number, height: number) => void,
        ) {
            remove.push(
                wrapMethod(component, "render", (draw) => (width) => {
                    const indentation = indentOf(width);
                    const lines = draw(width - indentation);
                    onDraw?.(width, lines.length);
                    if (hidden()) {
                        // Las mismas filas: al aparecer, nada se mueve.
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
                // Solo la primera línea que haya debajo del chat.
                from: -underneath.slice(0, i).reduce((n, other) => n + other.render(width).length, 0),
            })),
        );

        // Lo que Pi escribe al arrancar (contexto, skills, avisos) va tras la
        // cabecera y desplazaría la tarjeta del inicio: se ve al abrir el chat.
        for (const part of findDocument(tui)?.children.slice(1) ?? []) {
            remove.push(
                wrapMethod(part, "render", (draw) => (width) =>
                    hidden() ? [] : draw(width),
                ),
            );
        }

        // El editor de Pi y los que ponga después, como el de otra extensión.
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

// Donde se dibuja la miniatura: null sale de ahí y ahí vuelve. Si el pie tiene
// más de una línea, sube con el chat.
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
