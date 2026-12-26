import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { INNER, WIDTH } from "../../src/extensions/sidebar/box.ts";
import { Births } from "../../src/extensions/sidebar/births.ts";
import { MIN_ROWS, drawColumn } from "../../src/extensions/sidebar/column.ts";
import { drawSubagents } from "../../src/extensions/sidebar/subagents.ts";
import { setLanguage } from "../../src/shared/language.ts";
import { APART, agentRgb, distance, rolesOf } from "../../src/shared/roles.ts";
import type { Rgb } from "../../src/shared/roles.ts";
import { textArt } from "../../src/shared/null/icon.ts";
import type { Run } from "../../src/shared/subagents.ts";

afterEach(() => setLanguage("en"));

const theme = { fg: (_c: string, text: string) => text, bold: (text: string) => text } as never;

const art = textArt({});
const run = (number: number, status: Run["status"] = "running"): Run => ({
    id: `r${number}`,
    agent: "explorer",
    number,
    title: `Question ${number} ${"long ".repeat(20)}`,
    status,
    activity: "read src/a.ts",
    tool: "read",
    toolCalls: 2,
    tokens: 5000,
    cost: 0.01,
    startedAt: 0,
});

const draw = (runs: Run[], height: number, arriving = new Set<string>()) =>
    drawSubagents({ runs, arriving, art, now: 8000 }, height, theme);

test("each has its null, those at work first and the finished newest first", () => {
    setLanguage("es");
    const drawing = draw([run(1, "done"), run(2), run(3, "failed")], 50);
    const text = drawing.lines.join("\n");
    assert.deepEqual(drawing.slots.map(({ id, row }) => [id, row]), [["r2", 0], ["r3", 5], ["r1", 10]]);
    assert.ok(drawing.lines.every((line) => visibleWidth(line) <= INNER));
    assert.match(text, /Explorador 2[^]*Explorador 3[^]*Explorador 1/);
    assert.match(text, /read src\/a\.ts · 8s/);
    assert.match(text, /2 llamadas · 5k tokens · \$0\.010/);
});

test("in few rows they take a line each, and the rest are counted", () => {
    const runs = [run(1), run(2, "done"), run(3, "done")];
    const some = draw(runs, 7);
    assert.deepEqual([some.lines.length, some.slots.map(({ id }) => id)], [7, ["r1"]]);
    const none = draw(runs, 2);
    assert.equal(none.lines.length, 2);
    assert.match(none.lines[1]!, /2 more/);
    assert.equal(draw(runs, 1).lines.length, 1);
});

test("its place is empty while its null is on the way", () => {
    const [first] = draw([run(1)], 10, new Set(["r1"])).lines;
    assert.match(first!, /^\s+◐ Explorer 1/);
});

test("the panel fits in the lowest terminal and says how to open the screen", () => {
    const content = {
        status: { project: "p", folder: "~/p", mode: "manual" as const, profile: { name: "none", source: "none" }, session: "s", mcp: [], plugins: [] },
        tasks: [],
        processes: [],
        files: [],
        subagents: { runs: [1, 2, 3, 4].map((n) => run(n)), arriving: new Set<string>(), art, now: 0 },
    };
    const column = drawColumn(content as never, MIN_ROWS - 2, theme, (t) => t);
    const lines = column.lines.map(stripTerminalSequences);
    assert.ok(lines.length <= MIN_ROWS - 2);
    assert.ok(lines.every((line) => visibleWidth(line) === WIDTH));
    assert.match(lines.join("\n"), /SUBAGENTS[^\n]*4 running · alt\+w/);
    assert.ok(column.zones.some(({ id }) => id === "subagents"));
});

test("only a new run at work is born, and only with the panel and the chat's null", () => {
    const births = new Births();
    births.notice([run(1)], true);
    assert.equal(births.arriving.size, 0, "without null beside the chat");
    births.origin = { id: "null", row: 30, col: 1, width: 7, height: 4 };
    births.notice([run(1), run(2), run(3, "done")], true);
    births.notice([run(4)], false);
    births.notice([run(4)], true);
    assert.deepEqual([...births.arriving], ["r2"]);
});

test("each kind's color is far from the main null's and from the others', in every theme", () => {
    const folder = join(import.meta.dirname, "../../src/extensions/themes/palettes");
    // Also a theme built from the terminal's colors, whose main one can be any of these.
    const others = [[106, 200, 110], [245, 158, 66], [245, 100, 140], [80, 190, 245]].map(
        (color) => ({ main: color as unknown as Rgb, appearance: "dark", name: "system" }),
    );
    const palettes = readdirSync(folder).map((file) => {
        const palette = JSON.parse(readFileSync(join(folder, file), "utf8"));
        const hex = (token: string): string => {
            const value = palette.colors[token];
            return palette.vars?.[value] ?? value;
        };
        const color = hex(rolesOf(palette.name).logo);
        const main = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as unknown as Rgb;
        return { main, appearance: palette.appearance as string, name: palette.name as string };
    });
    for (const { main, appearance, name } of [...palettes, ...others]) {
        const topic = { name, appearance, getFgAnsi: () => `\x1b[38;2;${main.join(";")}m` } as never;
        const colors = ["explorer", "writer", "verifier", "review-risk"].map((agent) => agentRgb(agent, topic));
        colors.forEach((color, i) => {
            for (const other of [main, ...colors.slice(0, i)]) {
                assert.ok(distance(color, other) >= APART, `${name} ${main}: ${color} / ${other}`);
            }
        });
        // The reviewers are one kind.
        assert.deepEqual(agentRgb("review-readability", topic), colors[3]);
    }
});

test("a muted main color keeps each kind's own", () => {
    const topic = { name: "system", appearance: "dark", getFgAnsi: () => "\x1b[38;2;134;152;162m" } as never;
    assert.deepEqual(
        ["explorer", "writer", "verifier", "review-risk"].map((agent) => agentRgb(agent, topic)),
        [[245, 158, 66], [106, 200, 110], [245, 100, 140], [80, 190, 245]],
    );
});
