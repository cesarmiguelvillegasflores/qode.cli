import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Spacer, Text, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Container } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";
import { texts } from "./texts.ts";

export interface Limits {
    /** Las filas que puede ocupar ahora. */
    height: () => number;
    topic: () => Theme;
}

// Lo que solo se lee, frente a la lista o el campo con que se responde.
const isReadable = (child: Component) =>
    child instanceof Text || child instanceof Spacer || child instanceof DynamicBorder;

const blank = (line: string) => visibleWidth(line.trim()) === 0;

/**
 * Hace que una pregunta quepa en la pantalla. Pi la dibuja entera y recorta por abajo:
 * con un comando largo, las opciones quedaban fuera. Aquí se quedan fijas y se desplaza
 * lo que va antes, que hay que poder leer entero para aprobarlo.
 */
export function clamp(question: Container, { height, topic }: Limits) {
    let from = 0;
    // Lo que se ve de lo que se desplaza, y cuánto se puede bajar; 0 si cabe todo.
    let page = 1;
    let cap = 0;
    // De qué línea de Pi sale cada fila, para el ratón.
    let origins: (number | undefined)[] = [];

    const move = (rows: number) => {
        from = Math.max(0, Math.min(from + rows, cap));
    };

    wrapMethod(question, "render", (draw) => (width) => {
        const lines = draw(width);
        const maximum = height();
        const reply = question.children.findIndex((child) => !isReadable(child));
        const overflows = lines.length > maximum && reply > 0;
        // Pi se queda con las teclas de página si el menú no dice que son suyas.
        Object.assign(question, { capturesViewportInput: overflows });
        if (!overflows) {
            from = 0;
            cap = 0;
            origins = [];
            return lines;
        }

        const footerHeight = question.children
            .slice(reply)
            .reduce((total, child) => total + child.render(width).length, 0);
        const cutPoint = lines.length - footerHeight;
        // El borde de arriba no se desplaza, ni cuentan las líneas vacías que rodean al texto.
        let start = 1;
        let end = cutPoint;
        while (start < end && blank(lines[start]!)) {
            start++;
        }
        while (end > start && blank(lines[end - 1]!)) {
            end--;
        }
        let footer = Array.from({ length: footerHeight }, (_, i) => cutPoint + i);
        // El borde, el aviso y una línea vacía antes de las opciones.
        const FIXED_ONES = 3;
        if (maximum - FIXED_ONES - footer.length < FIXED_ONES) {
            footer = footer.filter((i) => !blank(lines[i]!));
        }
        page = Math.max(1, Math.min(maximum - FIXED_ONES - footer.length, end - start));
        cap = end - start - page;
        move(0);

        const views = Array.from({ length: page }, (_, i) => start + from + i);
        origins = [0, ...views, undefined, undefined, ...footer];
        const notice = ` ${texts().part(from + 1, from + page, end - start)}`;
        return [
            lines[0]!,
            ...views.map((i) => lines[i]!),
            topic().fg("warning", truncateToWidth(notice, width, "…")),
            "",
            ...footer.map((i) => lines[i]!),
        ];
    });

    wrapMethod(question as Component, "handleInput", (handleEvent) => (data) => {
        if (cap > 0) {
            // Una fila de la página anterior sirve de referencia.
            const jump = Math.max(1, page - 1);
            const rows = matchesKey(data, "pageUp")
                ? -jump
                : matchesKey(data, "pageDown")
                  ? jump
                  : matchesKey(data, "shift+up")
                    ? -1
                    : matchesKey(data, "shift+down")
                      ? 1
                      : undefined;
            if (rows !== undefined) {
                move(rows);
                return;
            }
        }
        handleEvent(data);
    });

    wrapMethod(question as Component, "handleMouse", (handleEvent) => (event) => {
        if (cap === 0) {
            return handleEvent(event);
        }
        if (event.type === "wheel") {
            move(event.wheelDelta ?? 0);
            return { handled: true };
        }
        const y = origins[event.y];
        return y === undefined ? undefined : handleEvent({ ...event, y });
    });
}
