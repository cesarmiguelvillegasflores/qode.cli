import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { paintWith } from "../roles.ts";
import { mark, makeTransparent } from "../transparency.ts";
import type { Zone } from "../zones.ts";
import { TRAVEL_FRAME, openLayer, move } from "./layer.ts";
import { drawPose, durationOf, onTheWay, poseAt } from "./motion.ts";
import { strokeOf } from "./size.ts";

export interface TravelOptions {
    tui: TUI;
    topic: () => Theme;
    from: Zone;
    // Se pide en cada fotograma: la terminal puede cambiar de tamaño.
    upTo: () => Zone;
    onArrive: () => void;
}

// null se desliza, sin hablar, de un dibujo suyo a otro, cambiando de tamaño
// por el camino. Devuelve cómo interrumpirlo: entonces no llega.
export function travel({ tui, topic, from, upTo, onArrive }: TravelOptions): () => void {
    makeTransparent(tui);
    const layer = openLayer(tui);
    const stroke = strokeOf(process.env);
    const beginning = Date.now();

    function draw() {
        const screen = { rows: tui.terminal.rows, columnCount: tui.terminal.columns };
        const output = poseAt(from, screen);
        const arrival = poseAt(upTo(), screen);
        const ms = Date.now() - beginning;
        if (ms >= durationOf(output, arrival)) {
            interrupt();
            onArrive();
            return;
        }
        const { dot, lines } = drawPose(onTheWay(output, arrival, ms), 0, stroke);
        move(
            layer,
            dot,
            lines.map((line) => paintWith(tui, topic(), "logo", line)),
        );
        mark(layer.lines);
        tui.requestRender();
    }
    function interrupt() {
        clearInterval(clock);
        layer.handle.hide();
    }

    const clock = setInterval(draw, TRAVEL_FRAME);
    clock.unref();
    draw();
    return interrupt;
}
