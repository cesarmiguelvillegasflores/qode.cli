import assert from "node:assert/strict";
import { test } from "node:test";
import { stripVTControlCharacters } from "node:util";
import { ExtensionSelectorComponent, initTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { clamp } from "../../src/extensions/panels/question.ts";

initTheme("dark");

const PAGE_UP = "\x1b[5~";
const PAGE_DOWN = "\x1b[6~";

function prepare(lines: number, height: number) {
    const chosenOnes: string[] = [];
    const text = Array.from({ length: lines }, (_, i) => `line${i + 1};`).join("\n");
    const question = new ExtensionSelectorComponent(
        `Allow bash?\n\n${text}`,
        ["Once", "Session", "Block"],
        (chosen) => chosenOnes.push(chosen),
        () => {},
    );
    const status = { height };
    clamp(question, {
        height: () => status.height,
        topic: () => ({ fg: (_c: string, t: string) => t }) as unknown as Theme,
    });
    const see = (width = 60) => question.render(width).map(stripVTControlCharacters);
    return { question, status, chosenOnes, see, everything: () => see().join("\n") };
}

test("a command taller than the screen always lets the options be seen", () => {
    const p = prepare(80, 20);
    assert.equal(p.see().length, 20);
    assert.match(p.everything(), /Allow bash\?/);
    assert.match(p.everything(), /Lines 1-\d+ of 82/);
    assert.match(p.everything(), /→ Once[^]*Session[^]*Block[^]*navigate/);
    // Chosen as always.
    p.question.handleInput("\x1b[B");
    assert.match(p.everything(), /→ Session/);
    p.question.handleInput("\r");
    assert.deepEqual(p.chosenOnes, ["Session"]);
});

test("it can be read whole with the page keys, without skipping anything", () => {
    const p = prepare(80, 20);
    const views = new Set<string>();
    for (let i = 0; i < 40; i++) {
        p.everything().match(/line\d+;/g)?.forEach((line) => views.add(line));
        p.question.handleInput(PAGE_DOWN);
    }
    assert.equal(views.size, 80);
    assert.match(p.everything(), /-82 of 82/);
    assert.match(p.everything(), /line80;[^]*→ Once/);
    for (let i = 0; i < 40; i++) {
        p.question.handleInput(PAGE_UP);
    }
    assert.match(p.everything(), /Lines 1-/);
});

test("the wheel and shift with the arrows move it line by line", () => {
    const p = prepare(80, 20);
    p.see();
    p.question.handleMouse({ type: "wheel", wheelDelta: 3, x: 1, y: 1 } as TuiMouseEvent);
    assert.match(p.everything(), /Lines 4-/);
    p.question.handleInput("\x1b[1;2A");
    assert.match(p.everything(), /Lines 3-/);
    p.question.handleInput("\x1b[1;2B");
    assert.match(p.everything(), /Lines 4-/);
});

test("if it fits it stays as it was and does not touch the page keys", () => {
    const p = prepare(3, 30);
    assert.doesNotMatch(p.everything(), /Lines/);
    assert.equal((p.question as any).capturesViewportInput, false);
    p.status.height = 10;
    assert.match(p.everything(), /Lines/);
    assert.equal((p.question as any).capturesViewportInput, true);
});

test("fits in whatever height there is and never loses the options", () => {
    const p = prepare(80, 40);
    for (let height = 10; height <= 90; height++) {
        p.status.height = height;
        for (const width of [30, 60, 120]) {
            const lines = p.see(width);
            assert.ok(lines.length <= height, `${height}: ${lines.length}`);
            assert.ok(lines.every((line) => visibleWidth(line) <= width));
            assert.match(lines.join("\n"), /Once[^]*Session[^]*Block/);
        }
    }
});
