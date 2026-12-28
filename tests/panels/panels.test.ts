import assert from "node:assert/strict";
import { test } from "node:test";
import { ExtensionSelectorComponent, initTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { panels } from "../../src/extensions/panels/index.ts";

initTheme("dark");

const text = (c: Component | undefined, width = 40) => c?.render(width).join("\n") ?? "";

function prepare() {
    const editor = {
        actionHandlers: new Map(),
        borderColor: (t: string) => `\x1b[34m${t}\x1b[39m`,
        onSubmit() {},
        render: () => ["EDITOR"],
        invalidate() {},
    };
    const container = new Container();
    container.addChild(editor);
    const terminal = { rows: 30, columns: 120 };
    const status = { isFree: true };
    let isOpen: Component | undefined;
    const tui = {
        terminal,
        children: [new Container(), container],
        showOverlay(panel: Component, options: { nonCapturing?: boolean }) {
            assert.ok(options.nonCapturing);
            isOpen = panel;
            return {
                hide: () => void (isOpen = undefined),
                getBounds: () => ({ row: 3, col: 21, width: 78, height: 20 }),
            };
        },
    };
    const eventList = new Map<string, Function>();
    // Where each panel says it is, for the help.
    const zones: unknown[] = [];
    panels({
        on: (name: string, f: Function) => eventList.set(name, f),
        events: {
            emit: (_e: string, data: unknown) => void zones.push(data),
            on: (name: string, f: Function) => eventList.set(name, f),
        },
    } as unknown as ExtensionAPI);
    const theme = {
        fg: (_c: string, t: string) => t,
        bold: (t: string) => t,
        getBgAnsi: (c: string) => (c === "selectedBg" ? "\x1b[42m" : ""),
    };
    const begin = (mode = "tui") =>
        eventList.get("session_start")!({}, {
            mode,
            isIdle: () => status.isFree,
            ui: { theme, custom: (f: Function) => void f(tui, theme, {}, () => {}) },
        });
    const put = (c: Component) => {
        container.clear();
        container.addChild(c);
    };
    return { container, editor, terminal, status, begin, put, eventList, panel: () => isOpen };
}

function menu(lines: string[]) {
    const received: number[] = [];
    return {
        received,
        lines,
        render: () => lines,
        invalidate() {},
        handleInput() {},
        handleMouse: (e: TuiMouseEvent) => {
            received.push(e.y);
            return { handled: true, focus: true };
        },
    };
}

test("the menu comes out in the panel and the editor stays in its place", () => {
    const t = prepare();
    t.begin();
    t.put(menu(["────", "Menu", "→ one", "  two"]));
    assert.equal(text(t.container), "EDITOR");
    assert.match(text(t.panel()), /Menu +esc/);
    assert.match(text(t.panel()), /\x1b\[42m▌  one/);
    t.put(t.editor);
    assert.equal(t.panel(), undefined);
    assert.equal(text(t.container), "EDITOR");
});

test("a menu that replaces another closes its panel", () => {
    const t = prepare();
    t.begin();
    t.put(menu(["first"]));
    t.put(menu(["segundo"]));
    assert.match(text(t.panel()), /segundo/);
});

test("what is asked while the agent works stays below", () => {
    const t = prepare();
    t.begin();
    const question = () => new ExtensionSelectorComponent("Allow bash?", ["Yes", "No"], () => {}, () => {});
    t.status.isFree = false;
    t.put(question());
    assert.equal(t.panel(), undefined);
    assert.match(text(t.container), /Allow bash\?/);
    t.status.isFree = true;
    t.put(question());
    assert.match(text(t.panel()), /Allow bash\?/);
});

test("what qode asks on its own stays below also with the agent stopped", () => {
    const t = prepare();
    t.begin();
    const question = () => new ExtensionSelectorComponent("Delete it?", ["Yes", "No"], () => {}, () => {});
    t.eventList.get("qode:ask")!(undefined);
    t.put(question());
    assert.equal(t.panel(), undefined);
    assert.match(text(t.container), /Delete it\?/);
    // Only that one: a menu opened afterwards comes out in the panel.
    t.put(question());
    assert.match(text(t.panel()), /Delete it\?/);
});

test("each line measures the panel's width, which fits in the terminal", () => {
    const t = prepare();
    t.begin();
    t.put(menu(["Menu", ...Array.from({ length: 40 }, (_, i) => `${i === 30 ? "→" : " "} ${"ñ字".repeat(i)}`)]));
    for (const rows of [5, 12, 30, 60]) {
        t.terminal.rows = rows;
        for (let width = 1; width <= 90; width++) {
            const lines = t.panel()!.render(width);
            assert.ok(lines.length <= rows);
            assert.ok(lines.every((line) => visibleWidth(line) === width), `${width}`);
        }
    }
});

test("does not shrink when filtering and keeps the background after a color", () => {
    const t = prepare();
    t.begin();
    const m = menu(["one", "two", "→ \x1b[31mthree\x1b[0m."]);
    t.put(m);
    const height = t.panel()!.render(40).length;
    assert.match(text(t.panel()), /three\x1b\[0m\x1b\[42m\./);
    m.lines.length = 1;
    assert.equal(t.panel()!.render(40).length, height);
});

test("the mouse reaches the menu's line, without taking the focus", () => {
    const t = prepare();
    t.begin();
    const m = menu(["────", "Menu", "", "", "  one"]);
    t.put(m);
    const y = t.panel()!.render(40).findIndex((line) => line.includes("one"));
    const event = { type: "press", button: "left", x: 5, y, screenX: 5, screenY: y, width: 40 } as TuiMouseEvent;
    const result = t.panel()!.handleMouse!(event);
    assert.deepEqual(m.received, [4]);
    assert.ok(result?.handled);
    assert.ok(!result.focus);
});

test("the border has the editor's color at every moment", () => {
    const t = prepare();
    t.begin();
    t.put(menu(["Menu"]));
    assert.match(text(t.panel()), /^ \x1b\[34m▁+\x1b\[39m /);
    assert.match(text(t.panel()), / \x1b\[34m▔+\x1b\[39m /);
    t.editor.borderColor = (s) => `\x1b[90m${s}\x1b[39m`;
    assert.match(text(t.panel()), /^ \x1b\[90m▁/);
});

test("on ending the session leaves it as it was, and /reload puts it back", () => {
    const t = prepare();
    t.begin();
    t.put(menu(["Reloading"]));
    t.eventList.get("session_shutdown")!();
    assert.equal(t.panel(), undefined);
    assert.equal(text(t.container), "Reloading");
    t.begin();
    t.put(t.editor);
    t.put(menu(["other"]));
    assert.match(text(t.panel()), /other/);
});

test("does nothing outside the TUI", () => {
    const t = prepare();
    t.begin("print");
    t.put(menu(["Menu"]));
    assert.equal(text(t.container), "Menu");
});
