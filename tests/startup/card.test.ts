import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LOGO } from "../../src/extensions/startup/logo.ts";
import { PET } from "../../src/shared/pet.ts";
import { drawCard, cardZones } from "../../src/extensions/startup/card.ts";
import type { Data } from "../../src/extensions/startup/card.ts";

const DATA: Data = {
    version: "1.0.0",
    info: [
        { label: "VERSION", value: "v1.0.0" },
        { label: "PATH", value: "~/Projects/qode", trimming: "start" },
        { label: "GIT", value: "dev" },
        { label: "TOOLS", value: "7 active" },
    ],
    shortcuts: [
        { id: "commands", key: "/", action: "commands" },
        { id: "stop", key: "escape", action: "stop" },
        { id: "help", key: "ctrl+h", action: "help" },
        { id: "exit", key: "ctrl+d", action: "exit" },
    ],
};

function draw(width: number, height: number, data = DATA) {
    return drawCard(data, width, height, (_color, text) => text);
}

const contains = (lines: string[], block: string[]) =>
    block.every((line) => lines.some((l) => l.includes(line)));

test("shows the mascot to the left of the logo, without borders", () => {
    const lines = draw(120, 40);
    assert.ok(contains(lines, LOGO));
    assert.ok(contains(lines, PET));
    const line = lines.find((l) => l.includes(LOGO[2]!))!;
    const pet = PET.find((p) => p.trim() !== "" && line.includes(p))!;
    assert.ok(line.indexOf(pet) < line.indexOf(LOGO[2]!));
    assert.doesNotMatch(lines.join(""), /[│─╭╮╰╯]/);
});

test("below, the summary in two aligned columns", () => {
    const summary = draw(120, 40).slice(-6, -2).map((l) => l.trim());
    assert.deepEqual(summary, [
        "VERSION  v1.0.0               /        commands",
        "PATH     ~/Projects/qode      escape   stop",
        "GIT      dev                  ctrl+h   help",
        "TOOLS    7 active             ctrl+d   exit",
    ]);
    // All rows start at the same column.
    const lines = draw(120, 40).slice(-6, -2);
    assert.equal(new Set(lines.map((l) => l.length - l.trimStart().length)).size, 1);
});

test("paints each part with its role", () => {
    const usages = new Map<string, string>();
    const info = DATA.info.map((d) => ({ ...d, highlighted: d.label === "VERSION" }));
    drawCard({ ...DATA, info }, 120, 40, (color, text) => {
        usages.set(text.trim(), color);
        return text;
    });
    const expected = { VERSION: "label", "v1.0.0": "datum", dev: "value", escape: "accent", stop: "value" };
    for (const [text, color] of Object.entries(expected)) {
        assert.equal(usages.get(text), color, text);
    }
    assert.equal([...usages].find(([text]) => text.includes(LOGO[2]!.trim()))?.[1], "logo");
});

test("trims the path from the start so it fits", () => {
    const path = `~/${"carpeta/".repeat(20)}final`;
    const data = { ...DATA, info: DATA.info.map((d) => (d.label === "PATH" ? { ...d, value: path } : d)) };
    const lines = draw(80, 40, data);
    const row = lines.find((l) => l.includes("PATH"))!;
    assert.ok(visibleWidth(row) <= 80);
    assert.match(row, /PATH {5}…[a-z/]*final {6}escape {3}stop/);
});

test("centers the drawing and the summary", () => {
    const lines = draw(120, 40).filter((l) => l.trim() !== "").slice(0, -4);
    const before = Math.min(...lines.map((l) => l.length - l.trimStart().length));
    const after = Math.min(...lines.map((l) => l.length - l.trimEnd().length));
    assert.ok(Math.abs(before - after) <= 1, `${before} vs ${after}`);
    // The summary, as a block: its rows measure the same with the padding.
    const summary = cardZones(DATA, 120, 40).find(({ id }) => id === "summary")!;
    assert.ok(Math.abs(summary.col - (120 - summary.col - summary.width)) <= 1);
});

test("centers vertically what it draws", () => {
    for (const height of [16, 17, 30, 31]) {
        const lines = draw(120, height);
        const up = lines.findIndex((l) => l.trim() !== "");
        // The last two are the invitation's place.
        const down = height - lines.length;
        assert.ok(up === down || up === down - 1, `height ${height}: ${up} and ${down}`);
    }
    const title = draw(120, 9);
    assert.equal(title.findIndex((l) => l.trim() !== ""), 4);
});

test("without room shows only the name", () => {
    // The drawing, the blank line, the summary's 4 rows and a line of space on each side, and
    // the invitation's two.
    const height = Math.max(PET.length, LOGO.length) + 9;
    assert.ok(contains(draw(120, height), PET));
    assert.deepEqual(
        draw(120, height - 1).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );

    // The mascot, the gap and the logo.
    const width = visibleWidth(PET[0]!) + 4 + visibleWidth(LOGO[0]!);
    assert.ok(contains(draw(width, 40), PET));
    assert.deepEqual(
        draw(width - 1, 40).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );
});

test("the invitation goes centered below the summary and also without room for the drawing", () => {
    const data = { ...DATA, invitation: { before: "Press ", key: "Enter", after: " to start" } };
    const lines = draw(120, 40, data);
    assert.equal(lines.at(-1)!.trim(), "Press Enter to start");
    assert.equal(lines.at(-2), "");
    assert.deepEqual(draw(120, 40).slice(0, -1), lines.slice(0, -1));
    assert.deepEqual(
        draw(40, 10, data).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0", "Press Enter to start"],
    );
});

test("never exceeds the width or the height", () => {
    const paint = (_color: string, text: string) => `\u001b[31m${text}\u001b[39m`;
    const longOnes = {
        ...DATA,
        version: "10.20.30-beta.40",
        info: DATA.info.map((d) => ({ ...d, value: d.value.repeat(20) })),
    };
    const invitation = { before: "Press ", key: "Enter", after: " to start creating" };
    for (const data of [DATA, longOnes, { ...DATA, invitation }]) {
        for (let width = 1; width <= 140; width++) {
            for (const height of [5, 11, 40]) {
                const lines = drawCard(data, width, height, paint);
                assert.ok(lines.length <= Math.max(height, 1), `${width}×${height}: too tall`);
                assert.ok(Math.max(...lines.map(visibleWidth)) <= width, `${width}×${height}: goes off`);
            }
        }
    }
});

test("the zones point at the mascot, the summary, its data and each shortcut on its row", () => {
    for (const [width, height] of [[120, 40], [80, 20], [200, 19]] as const) {
        const lines = draw(width, height);
        for (const { id, row, col, width: measure, height: rows } of cardZones(DATA, width, height)) {
            const chunk = lines[row]!.slice(col, col + measure);
            if (id === "mascot") {
                assert.equal(rows, PET.length);
                assert.equal(chunk, PET[0]);
            } else if (id === "logo") {
                // The logo alone, centered: where it will be during the welcome.
                assert.equal(rows, LOGO.length);
                assert.equal(draw(width, height, { ...DATA, mascot: "logo-only" })[row]!.slice(col, col + measure), LOGO[0]);
            } else if (id === "summary") {
                assert.equal(rows, 4);
                assert.deepEqual(lines.slice(row, row + rows).map((l) => l.slice(col, col + measure).trim()), lines.slice(-6, -2).map((l) => l.trim()));
            } else if (id === "data") {
                // The first column: the labels with their values.
                assert.equal(rows, DATA.info.length);
                DATA.info.forEach(({ label }, i) => {
                    assert.ok(lines[row + i]!.slice(col, col + measure).startsWith(label));
                });
            } else {
                const i = DATA.shortcuts.findIndex((a) => id === `shortcut:${a.id}`);
                const { key, action } = DATA.shortcuts[i]!;
                assert.match(chunk, new RegExp(`^${key.replace(/[+/]/g, "\\$&")} +${action}$`));
                assert.equal(row, cardZones(DATA, width, height).find((z) => z.id === "shortcut:commands")!.row + i);
            }
        }
    }
    assert.deepEqual(cardZones(DATA, 120, 5), []);
});

test("during the welcome leaves the mascot's gap or centers the logo alone", () => {
    const complete = draw(120, 40);
    const zones = cardZones(DATA, 120, 40);
    const mascot = zones.find(({ id }) => id === "mascot")!;
    const logo = zones.find(({ id }) => id === "logo")!;

    const gap = draw(120, 40, { ...DATA, mascot: "no-mascot" });
    assert.equal(gap.length, complete.length);
    gap.forEach((line, i) => {
        // The same, with spaces where the mascot was.
        const noMascot = complete[i]!.slice(0, mascot.col) + " ".repeat(mascot.width) + complete[i]!.slice(mascot.col + mascot.width);
        assert.equal(line, i >= mascot.row && i < mascot.row + mascot.height ? noMascot : complete[i]);
    });
    assert.doesNotMatch(gap.join("\n"), /▛/);

    const only = draw(120, 40, { ...DATA, mascot: "logo-only" });
    assert.equal(only.length, complete.length);
    assert.equal(only.at(-3), complete.at(-3));
    LOGO.forEach((line, i) => assert.equal(only[logo.row + i]!.slice(logo.col, logo.col + logo.width), line));
    assert.ok(Math.abs(logo.col - (120 - logo.col - logo.width)) <= 1, "centered");
    assert.doesNotMatch(only.join("\n"), /▛/);

    // The zones do not depend on the status: the mascot always knows where to return.
    for (const status of ["no-mascot", "logo-only"] as const) {
        assert.deepEqual(cardZones({ ...DATA, mascot: status }, 120, 40), zones);
    }
});
