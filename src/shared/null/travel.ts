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
    // Asked on each frame: the terminal may change size.
    upTo: () => Zone;
    onArrive: () => void;
    // Without it, the main null's color.
    paint?: (line: string) => string;
    // How long it takes, in milliseconds, when the usual is too quick to be seen.
    duration?: number;
}

// null slides, without talking, from one drawing of itself to another, changing size on the
// way. Returns how to interrupt it: then it does not arrive.
export function travel({ tui, topic, from, upTo, onArrive, paint, duration }: TravelOptions): () => void {
    makeTransparent(tui);
    const layer = openLayer(tui);
    const stroke = strokeOf(process.env);
    const beginning = Date.now();

    function draw() {
        const screen = { rows: tui.terminal.rows, columnCount: tui.terminal.columns };
        const output = poseAt(from, screen);
        const arrival = poseAt(upTo(), screen);
        const usual = durationOf(output, arrival);
        const ms = ((Date.now() - beginning) * usual) / (duration ?? usual);
        if (ms >= usual) {
            interrupt();
            onArrive();
            return;
        }
        const { dot, lines } = drawPose(onTheWay(output, arrival, ms), 0, stroke);
        move(
            layer,
            dot,
            lines.map((line) => paint?.(line) ?? paintWith(tui, topic(), "logo", line)),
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
