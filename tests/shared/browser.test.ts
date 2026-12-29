import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { Browser } from "../../src/shared/browser.ts";
import type { BrowserItem, BrowserOptions } from "../../src/shared/browser.ts";

const theme = { fg: (_c: string, t: string) => t, bold: (t: string) => t } as unknown as Theme;
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const ESC = "\x1b";
const PAGE_DOWN = "\x1b[6~";

const ITEMS: BrowserItem[] = [
    { id: "one", group: "First", title: "Alpha" },
    { id: "two", group: "First", title: "Beta" },
    { id: "three", group: "Second", title: "Gamma" },
];

function open(extra: Partial<BrowserOptions<BrowserItem>> = {}, rows = 16) {
    let closed = false;
    const browser = new Browser({
        title: "Docs",
        items: ITEMS,
        content: (item) => Array.from({ length: 40 }, (_, i) => `${item.id} line ${i + 1}`),
        texts: { find: "Search", noResults: "Nothing", list: "list help", reading: "reading help" },
        closeKeys: ["alt+h"],
        theme,
        terminalRows: () => rows,
        border: (text) => text,
        redraw: () => {},
        close: () => (closed = true),
        ...extra,
    });
    const screen = (width = 100) => browser.render(width).join("\n").replace(/\x1b\[[0-9;]*m|\x1b_[^\x07]*\x07/g, "");
    const press = (...keys: string[]) => keys.forEach((key) => browser.handleInput(key));
    return { browser, screen, press, closed: () => closed };
}

test("it fills the terminal with the list by groups and the chosen item beside it", () => {
    const { browser, screen } = open();
    const lines = browser.render(100);
    assert.equal(lines.length, 16);
    assert.ok(lines.every((line) => visibleWidth(line) === 100));
    assert.match(screen(), /First[^]*› Alpha[^]*Beta[^]*Second[^]*Gamma/);
    assert.match(screen(), /one line 1/);
});

test("the arrows choose, and enter gives the keyboard to the content", () => {
    const { screen, press, closed } = open();
    screen();
    press(DOWN);
    assert.match(screen(), /two line 1/);
    press("\r", DOWN, DOWN);
    assert.doesNotMatch(screen(), /two line 1 /);
    assert.match(screen(), /two line 3[^]*reading help/);
    press(PAGE_DOWN);
    screen();
    // Escape goes back to the list, and only then closes.
    press(ESC);
    assert.equal(closed(), false);
    press(UP);
    assert.match(screen(), /one line 1[^]*list help/);
    press(ESC);
    assert.equal(closed(), true);
});

test("typing searches, and escape clears the search before closing", () => {
    const { screen, press, closed } = open();
    press("g", "a", "m");
    assert.match(screen(), /› Gamma/);
    assert.doesNotMatch(screen(), /Alpha/);
    assert.match(screen(), /three line 1/);
    press("z", "z");
    assert.match(screen(), /Nothing/);
    press(ESC);
    assert.equal(closed(), false);
    assert.match(screen(), /Alpha/);
});

test("with a chooser, enter chooses the item instead", () => {
    const chosen: string[] = [];
    const { press } = open({ choose: (item) => chosen.push(item.id), picked: "two" });
    press("\r");
    assert.deepEqual(chosen, ["two"]);
});

test("it opens on an item, reading from the line asked for", () => {
    const { screen } = open({ picked: "three", reading: true, startLine: (lines) => lines.indexOf("three line 7") });
    assert.match(screen(), /three line 7/);
    assert.doesNotMatch(screen(), /three line 6 /);
});

test("in a narrow terminal the list and the content take turns", () => {
    const { screen, press } = open();
    assert.doesNotMatch(screen(60), /one line 1/);
    press("\r");
    assert.match(screen(60), /one line 1/);
    assert.doesNotMatch(screen(60), /Gamma/);
});

test("the key that opened it closes it", () => {
    const { press, closed } = open();
    press("\x1bh");
    assert.equal(closed(), true);
});

test("it says which content is on screen, and draws it again when asked", () => {
    const shown: string[] = [];
    let word = "before";
    const { browser, screen, press } = open({ shows: (item) => shown.push(item.id), content: () => [word] });
    // In a narrow terminal, only once it is read.
    screen(60);
    assert.deepEqual(shown, []);
    screen();
    press(DOWN);
    assert.match(screen(), /before/);
    assert.deepEqual(shown, ["one", "two"]);
    word = "after";
    browser.invalidate();
    assert.match(screen(), /after/);
});
