import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { SpeechBubble, SPROUT_DURATION, sprout, bubbleSpot } from "../../../src/shared/null/bubble.ts";
import type { Content } from "../../../src/shared/null/bubble.ts";
import { fakeClock } from "../clock.ts";

const SCREEN = { rows: 40, columnCount: 110 };
const THUMBNAIL = { id: "null", row: 36, col: 1, width: 7, height: 4 };

test("comes out towards where there is more room, with the tail over null's center", () => {
    const above = bubbleSpot(THUMBNAIL, SCREEN, 58);
    // Up to the top bar, without covering it.
    assert.deepEqual(above, { tail: { side: "down", col: 3 }, col: 1, width: 58, maxHeight: 35 });

    const up = { id: "null", row: 1, col: 90, width: 14, height: 8 };
    const underneath = bubbleSpot(up, SCREEN, 58);
    assert.equal(underneath.tail.side, "up");
    assert.equal(underneath.col + underneath.width, 110);
    assert.equal(underneath.col + underneath.tail.col, 97);
    assert.equal(underneath.maxHeight, 31);
});

test("always fits on the screen", () => {
    for (const columnCount of [20, 50, 80]) {
        for (const rows of [6, 14, 24]) {
            const spot = bubbleSpot({ ...THUMBNAIL, row: rows - 4 }, { rows, columnCount }, 58);
            assert.ok(spot.col >= 0 && spot.col + spot.width <= columnCount);
            assert.ok(spot.maxHeight >= 5);
        }
    }
});

test("on coming out grows without moving the tail", () => {
    const spot = bubbleSpot({ ...THUMBNAIL, col: 60 }, SCREEN, 58);
    const tip = spot.col + spot.tail.col;
    let previous = 0;
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        const { width, height, col, tail } = sprout(spot, 24, progress);
        assert.equal(col + tail.col, tip);
        assert.ok(width > previous && height <= 24);
        previous = width;
    }
    const { width, height, col, tail } = sprout(spot, 24, 1);
    assert.deepEqual({ width, height, col, tail }, { width: 58, height: 24, col: spot.col, tail: spot.tail });
});

test("is drawn stuck to null, follows it and passes the pointer to its content", (t) => {
    fakeClock(t);
    const eventList: TuiMouseEvent[] = [];
    const content: Content = {
        focused: false,
        width: 28,
        draw: (width) => ["hello".padEnd(width), "goodbye".padEnd(width)],
        handleInput() {},
        handleMouse: (event) => void eventList.push(event),
    };
    let nullValue = THUMBNAIL;
    let asks = 0;
    const balloon = new SpeechBubble({
        tui: { terminal: { rows: 40, columns: 110 }, requestRender: () => asks++ } as unknown as TUI,
        content,
        nullValue: () => nullValue,
        border: (text) => text,
    });
    const draw = () => {
        const width = balloon.options.width as number;
        const lines = balloon.render(width);
        assert.ok(lines.every((line) => visibleWidth(line) === width));
        return lines;
    };
    // While it comes out, empty and without pointer.
    assert.doesNotMatch(draw().join(""), /hello/);
    balloon.handleMouse({ type: "click", button: "left", x: 5, y: 1, width: 30 } as TuiMouseEvent);
    assert.equal(eventList.length, 0);

    t.mock.timers.tick(SPROUT_DURATION + 20);
    const lines = draw();
    assert.match(lines[1]!, /hello/);
    assert.match(lines.at(-1)!, /^ ▔▔▼▔+ $/);
    assert.equal(balloon.options.row, 36 - lines.length);
    // It no longer asks for more frames.
    const upTo = asks;
    t.mock.timers.tick(500);
    assert.equal(asks, upTo);

    balloon.handleMouse({ type: "click", button: "left", x: 5, y: 2, width: 30 } as TuiMouseEvent);
    assert.equal(eventList[0]?.y, 1);
    assert.equal(eventList[0]?.x, 4);

    nullValue = { ...THUMBNAIL, row: 2, height: 8 };
    assert.match(draw()[0]!, /▲/);
    assert.equal(balloon.options.row, 10);
});
