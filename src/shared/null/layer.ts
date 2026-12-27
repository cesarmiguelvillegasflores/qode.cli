import { visibleWidth } from "@earendil-works/pi-tui";
import type {
    Component,
    OverlayHandle,
    OverlayOptions,
    TUI,
    TuiMouseEvent,
    TuiMouseEventResult,
} from "@earendil-works/pi-tui";
import type { Point } from "./motion.ts";

// About 20 frames per second, only while null is on stage.
export const FRAME_IMAGE = 50;
// And about 60 while it travels, the most pi draws.
export const TRAVEL_FRAME = 16;

// An overlay without focus whose lines and position change on each frame: pi keeps the options
// by reference, so changing them is enough.
export interface Layer {
    options: OverlayOptions;
    handle: OverlayHandle;
    lines: string[];
}

type Mouse = (event: TuiMouseEvent) => TuiMouseEventResult | undefined;

export function openLayer(tui: TUI, hiddenOne = false, mouse?: Mouse, visible?: () => boolean): Layer {
    const options: OverlayOptions = { row: 0, col: 0, width: 1, nonCapturing: true, ...(visible && { visible }) };
    const layer = { options, lines: [] as string[] } as Layer;
    const component: Component = {
        render: () => layer.lines,
        invalidate() {},
        ...(mouse && { handleMouse: mouse }),
    };
    layer.handle = tui.showOverlay(component, options);
    layer.handle.setHidden(hiddenOne);
    return layer;
}

export function move(layer: Layer, dot: Point, lines: string[]) {
    layer.options.row = dot.row;
    layer.options.col = dot.col;
    layer.options.width = Math.max(1, ...lines.map(visibleWidth));
    layer.lines = lines;
}
