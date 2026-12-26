import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { fullCells, drawLine, lineZones } from "../../src/extensions/topbar/line.ts";
import type { Data } from "../../src/extensions/topbar/line.ts";

const DATA: Data = {
    folder: "~/Projects/qode_cli",
    branch: "main",
    model: "claude-opus-5-5",
    level: "high",
};

function draw(data: Data, width: number) {
    return drawLine(data, width, (_color, text) => text);
}

test("shows all the data in order", () => {
    assert.equal(
        draw(DATA, 120),
        " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 · high",
    );
});

test("leaves out what is not there", () => {
    assert.equal(draw({ folder: "/tmp" }, 80), " qode.cli · /tmp · no model");
    assert.equal(draw({ folder: "/tmp", model: "m" }, 80), " qode.cli · /tmp · m");
});

test("shortens the folder first, from the start", () => {
    const longOnes = { ...DATA, folder: `~/${"carpeta/".repeat(10)}final` };
    const line = draw(longOnes, 60);
    assert.equal(visibleWidth(line), 60);
    assert.match(line, /qode\.cli · …\S*final · main · claude-opus-5-5 · high$/);
});

test("removes the branch and the folder when shortening is not enough", () => {
    assert.equal(draw(DATA, 64), " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 · high");
    assert.equal(draw(DATA, 56), " qode.cli · …ts/qode_cli · main · claude-opus-5-5 · high");
    assert.equal(draw(DATA, 51), " qode.cli · …ects/qode_cli · claude-opus-5-5 · high");
    assert.equal(draw(DATA, 46), " qode.cli · claude-opus-5-5 · high");
    assert.equal(draw(DATA, 20), " qode.cli");
    assert.equal(draw(DATA, 3), " q…");
});

test("no line exceeds the width", () => {
    const oddCases: Data = {
        folder: `~/${"日本語/".repeat(30)}final`,
        branch: "topic-".repeat(40),
        model: "模型".repeat(30),
        level: "xhigh",
    };
    for (let width = 0; width <= 200; width++) {
        for (const data of [DATA, oddCases]) {
            assert.ok(visibleWidth(draw(data, width)) <= width, `width ${width}`);
        }
    }
});

test("escapes control characters", () => {
    const line = draw({ folder: "/tmp", branch: "a\u001b[2Kb", model: "m" }, 80);
    assert.match(line, /a\\u001b\[2Kb/);
});

test("the zones match what is drawn", () => {
    for (const width of [120, 60, 30, 12, 3]) {
        const line = draw(DATA, width);
        const zones = lineZones(DATA, width);
        for (const { row, col, width: measure, height } of zones) {
            assert.equal(row, 0);
            assert.equal(height, 1);
            const chunk = line.slice(col, col + measure);
            assert.equal(chunk.trim(), chunk);
            assert.notEqual(chunk, "");
            // The frame's sides fall on spaces or outside the line.
            assert.match(line[col - 1] ?? " ", / /);
            assert.match(line[col + measure] ?? " ", / /);
        }
    }
    assert.deepEqual(
        lineZones(DATA, 120).map(({ id }) => id),
        ["qode", "folder", "branch", "model", "reasoning"],
    );
    assert.deepEqual(lineZones(DATA, 1), []);
});

const NOW = Date.UTC(2026, 11, 23, 20, 0, 0);
const WITH_CONSUMPTION: Data = {
    ...DATA,
    consumption: {
        context: 6,
        cost: 0,
        usage: {
            windows: [
                { name: "5h", percentage: 72, resetAt: NOW + 2 * 3_600_000 + 13 * 60_000 },
                { name: "7d", percentage: 91 },
            ],
        },
        now: NOW,
    },
};

test("puts the consumption on the right, with a margin", () => {
    const line = draw(WITH_CONSUMPTION, 180);
    assert.equal(visibleWidth(line), 180);
    assert.match(line, /^ qode\.cli · ~\/Projects\/qode_cli · main · claude-opus-5-5 · high {3,}/);
    assert.match(line, / ctx ■■■■■■■■ 6% ◇ \$0\.000 ◇ 5h ■■■■■■■■ 72% 2h13m ◇ 7d ■■■■■■■■ 91%⚠ $/);
});

test("paints the filled cells with the gradient and the empty ones off", () => {
    const colors: unknown[] = [];
    drawLine({ folder: "/tmp", model: "m", consumption: { context: 50, cost: 0, now: NOW } }, 120, (color, text) => {
        if (text === "■" || text.endsWith("%")) colors.push(color);
        return text;
    });
    // Four filled cells at their point of the gradient, four empty and the 50%.
    assert.deepEqual(colors, [0.0625, 0.1875, 0.3125, 0.4375, ...Array(4).fill("scrollbarTrack"), 0.5]);
});

test("without a limit shows what was spent, without a window name says usage, and without a datum leaves it out", () => {
    assert.match(
        draw({ folder: "/tmp", model: "m", consumption: { context: null, cost: 0.5, usage: { spent: 3 }, now: NOW } }, 80),
        / ctx \? ◇ \$0\.500 ◇ usage \$3\.000 $/,
    );
    assert.match(
        draw({ folder: "/tmp", model: "m", consumption: { context: 0, cost: 0, usage: { windows: [{ percentage: 25 }] }, now: NOW } }, 80),
        / usage ■{8} 25% $/,
    );
    assert.match(draw({ folder: "/tmp", model: "m", consumption: { context: 0, cost: 0, now: NOW } }, 80), /\$0\.000 $/);
});

test("the speed goes after the cost and is the first thing removed", () => {
    const withValue = (speed: number | null) => ({ ...WITH_CONSUMPTION, consumption: { ...WITH_CONSUMPTION.consumption!, speed } });
    assert.match(draw(withValue(null), 180), / \$0\.000 ◇ – tok\/s ◇ 5h /);
    assert.match(draw(withValue(41.6), 180), / \$0\.000 ◇ 42 tok\/s ◇ 5h /);
    assert.equal(draw(withValue(42), 80), draw(WITH_CONSUMPTION, 80));
    assert.deepEqual(
        lineZones(withValue(42), 200).map(({ id }) => id).slice(5),
        ["context", "cost", "speed", "usage"],
    );
});

test("when room is short removes the bars first and then segments", () => {
    assert.equal(
        draw(WITH_CONSUMPTION, 140),
        " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 · high         ctx ■■■■■■■■ 6% ◇ $0.000 ◇ 5h ■■■■■■■■ 72% 2h13m ◇ 7d ■■■■■■■■ 91%⚠ ",
    );
    assert.equal(
        draw(WITH_CONSUMPTION, 110),
        " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 · high            ctx 6% ◇ $0.000 ◇ 5h 72% ◇ 7d 91%⚠ ",
    );
    // The branch and the cost drop, and the folder is shortened.
    assert.equal(draw(WITH_CONSUMPTION, 82), " qode.cli · …ojects/qode_cli · claude-opus-5-5 · high   ctx 6% ◇ 5h 72% ◇ 7d 91%⚠ ");
    assert.equal(draw(WITH_CONSUMPTION, 20), " qode.cli");
});

test("with consumption, no line exceeds the width and the zones match", () => {
    for (let width = 0; width <= 200; width++) {
        const line = draw(WITH_CONSUMPTION, width);
        assert.ok(visibleWidth(line) <= width, `width ${width}`);
        for (const { col, width: measure } of lineZones(WITH_CONSUMPTION, width)) {
            const chunk = [...line].slice(col, col + measure).join("");
            assert.equal(chunk.trim(), chunk);
            assert.notEqual(chunk, "");
        }
    }
    assert.deepEqual(
        lineZones(WITH_CONSUMPTION, 200).map(({ id }) => id),
        ["qode", "folder", "branch", "model", "reasoning", "context", "cost", "usage"],
    );
    const [usage] = lineZones(WITH_CONSUMPTION, 200).filter(({ id }) => id === "usage");
    assert.equal(usage && usage.col + usage.width, 199);
});

test("the cells round between 0 and 8", () => {
    assert.deepEqual([0, 6, 10, 50, 100, 140, -5].map(fullCells), [0, 0, 1, 4, 8, 8, 0]);
});

test("the reasoning level has its color, and nothing else changes with it", () => {
    const colors = (level: Data["level"]) => {
        const parts: [unknown, string][] = [];
        drawLine({ ...DATA, level }, 120, (color, text) => (parts.push([color, text]), text));
        return parts;
    };
    const levels = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
    const ownItems = levels.map((level) => {
        const parts = colors(level);
        assert.deepEqual(parts.filter(([, text]) => text !== level), colors("high").filter(([, t]) => t !== "high"));
        return parts.find(([, text]) => text === level)?.[0];
    });
    assert.equal(new Set(ownItems).size, levels.length);
});
