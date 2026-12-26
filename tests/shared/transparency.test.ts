import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences } from "@earendil-works/pi-tui";
import { PET } from "../../src/shared/pet.ts";
import { mascotLines } from "../../src/shared/null/motion.ts";
import { compose, backgroundAt, mark, mask, makeTransparent } from "../../src/shared/transparency.ts";
import { frameCells, frameLines } from "../../src/shared/frame.ts";

const GREEN = "\x1b[48;2;0;80;0m";
const PINK = "\x1b[38;2;200;150;200m";

// The mask cell at the row and column of PET inside mascotLines(0), which has an empty row
// above.
function petCell(f: number, c: number) {
    return mask(mascotLines(0))[f + 1]![c];
}

test("outside null's silhouette it is not painted; the face is", () => {
    const rows = mask(mascotLines(0));
    // The free row when floating and the gap to the balloon.
    assert.ok(rows[0]!.every((cell) => cell === "outside"));
    assert.ok(rows.every((row) => row.at(-1) === "outside"));
    // The corners.
    assert.equal(petCell(0, 0), "outside");
    assert.equal(petCell(6, 13), "outside");
    // The gaps of the face, between the eyes.
    assert.equal(PET[2]![8], " ");
    assert.equal(petCell(2, 8), "opaque");
    assert.equal(petCell(4, 8), "opaque");
});

test("the outline's half blocks take the background below, and the face's do not", () => {
    // The ear: "▄" with its empty half above, outwards.
    assert.equal(PET[0]![5], "▄");
    assert.equal(petCell(0, 5), "border");
    // The feet and the chin: "▀" with its empty half below, outwards.
    assert.equal(PET[6]![5], "▀");
    assert.equal(petCell(6, 5), "border");
    assert.equal(petCell(5, 1), "border");
    // The top of the face: "▀" with its empty half below, towards the face.
    assert.equal(PET[1]![7], "▀");
    assert.equal(petCell(1, 7), "opaque");
    assert.equal(petCell(1, 5), "opaque");
    // The full blocks.
    assert.equal(petCell(1, 2), "opaque");
});

test("the balloon is opaque inside its border and transparent outside", () => {
    const balloon = [
        " ╭─────╮",
        " │ text│",
        "◀│     │",
        " ╰─────╯",
    ];
    const rows = mask(balloon);
    assert.equal(rows[0]![0], "outside");
    assert.equal(rows[2]![0], "border");
    assert.equal(rows[0]![1], "border");
    assert.equal(rows[1]![7], "border");
    assert.equal(rows[2]![3], "opaque");
    assert.equal(rows[1]![3], "opaque");
});

test("backgroundAt follows the line's active background", () => {
    const line = `ab${GREEN}cd\x1b[0mef\x1b[44mgh\x1b[49mij\x1b[48;5;22mkl`;
    assert.equal(backgroundAt(line, 0), "");
    assert.equal(backgroundAt(line, 2), GREEN);
    assert.equal(backgroundAt(line, 4), "");
    assert.equal(backgroundAt(line, 6), "\x1b[44m");
    assert.equal(backgroundAt(line, 8), "");
    assert.equal(backgroundAt(line, 10), "\x1b[48;5;22m");
    // A text color does not change the background.
    assert.equal(backgroundAt(`${GREEN}${PINK}xy`, 1), GREEN);
});

test("compose lets what is below show outside and puts its background on the borders", () => {
    const base = `${GREEN}${"x".repeat(10)}\x1b[0m`;
    const line = `${PINK}  ▄█ \x1b[39m`;
    const result = compose(base, line, ["outside", "outside", "border", "opaque", "outside"], 3, 10);
    assert.equal(stripTerminalSequences(result), "xxxxx▄█xxx");
    // The half block gets the green background; the full block, the terminal's.
    const beforeHalf = result.slice(0, result.indexOf("▄"));
    assert.ok(beforeHalf.endsWith(GREEN));
    const beforeFull = result.slice(result.indexOf("▄") + 1, result.indexOf("█"));
    assert.ok(!beforeFull.includes(GREEN));
    // What comes after the drawing stays green.
    const after = result.slice(result.indexOf("█") + 1);
    assert.ok(after.includes(GREEN));
});

function fakeTui() {
    let calls = 0;
    const tui = {
        compositeLineAt: (_base: string, line: string, _col: number, _width: number, _total: number) => {
            calls++;
            return line;
        },
    };
    return { tui, calls: () => calls };
}

test("wraps compositeLineAt only once and marked lines are composed that way", () => {
    const { tui, calls } = fakeTui();
    makeTransparent(tui);
    const wrapped = tui.compositeLineAt;
    makeTransparent(tui);
    assert.equal(tui.compositeLineAt, wrapped);
    const lines = [`${PINK} ▄ \x1b[39m`];
    mark(lines);
    const base = `${GREEN}xxxxx\x1b[0m`;
    assert.equal(stripTerminalSequences(tui.compositeLineAt(base, lines[0]!, 1, 3, 5)), "xx▄xx");
    assert.equal(calls(), 0);
    // The others go to pi's.
    tui.compositeLineAt(base, "another unmarked", 1, 4, 5);
    assert.equal(calls(), 1);
});

test("without compositeLineAt wraps nothing", () => {
    const tui = {};
    makeTransparent(tui);
    assert.deepEqual(Object.keys(tui), []);
});

test("the panels' frame: corners outside, rules over the background below, opaque inside", () => {
    assert.deepEqual(frameCells(3, 4), [
        ["outside", "border", "border", "outside"],
        ["border", "opaque", "opaque", "border"],
        ["outside", "border", "border", "outside"],
    ]);
    const lines = frameLines(["  ab        ", "            "], 14, (t) => `${PINK}${t}\x1b[39m`);
    assert.deepEqual(lines.map(stripTerminalSequences), [" ▁▁▁▁▁▁▁▁▁▁▁▁ ", "▕  ab        ▏", "▕            ▏", " ▔▔▔▔▔▔▔▔▔▔▔▔ "]);
    // Over a green line: the corner lets the base show, the rule carries its background and the
    // inside (the panel's spaces) does not.
    const { tui } = fakeTui();
    makeTransparent(tui);
    const base = `${GREEN}${"x".repeat(16)}\x1b[0m`;
    const up = tui.compositeLineAt(base, lines[0]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(up), "xx▁▁▁▁▁▁▁▁▁▁▁▁xx");
    // The green background goes between the last reset and the rule.
    const beforeRule = up.slice(0, up.indexOf("▁"));
    assert.ok(beforeRule.slice(beforeRule.lastIndexOf("\x1b[0m")).includes(GREEN));
    const half = tui.compositeLineAt(base, lines[1]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(half), "x▕  ab        ▏x");
    const inner = half.slice(half.indexOf("▕") + 1, half.indexOf("ab"));
    assert.ok(!inner.includes(GREEN));
});
