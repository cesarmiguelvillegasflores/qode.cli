import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Text, setKeybindings } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { ACTIVITY_EVENT } from "../../src/shared/activity.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../src/shared/zones.ts";
import { MODE_STATUS } from "../../src/shared/mode.ts";
import { chat } from "../../src/extensions/chat/index.ts";
import { panels } from "../../src/extensions/panels/index.ts";
import { fakeClock } from "../shared/clock.ts";

// Pi does not export it.
const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

setKeybindings(new PiKeys());
// So the miniature does not depend on the terminal they run on.
for (const variableName of ["KITTY_WINDOW_ID", "KITTY_PID", "GHOSTTY_RESOURCES_DIR", "TERM"]) {
    delete process.env[variableName];
}
const MINI_ROW = "⣿⡇⡢ ⠰⢸";

function prepare({ messages = false, written = "", withCard = true, columnCount = 100 } = {}) {
    const handlers = new Map<string, Function[]>();
    const subscribers = new Map<string, Function[]>();
    const notices: { event: string; data: any }[] = [];
    const append = (map: Map<string, Function[]>) => (name: string, f: Function) =>
        void map.set(name, [...(map.get(name) ?? []), f]);
    const emitNotice = (event: string, data: unknown) => {
        notices.push({ event, data });
        subscribers.get(event)?.forEach((f) => f(data));
    };
    const pi = { on: append(handlers), events: { on: append(subscribers), emit: emitNotice } } as unknown as ExtensionAPI;
    // As in cli.ts: the chat draws outside the panels.
    panels(pi);
    chat(pi);

    const clicks: TuiMouseEvent[] = [];
    let text = written;
    const editor = {
        actionHandlers: new Map(),
        onSubmit() {},
        getText: () => text,
        render: (width: number) => ["─".repeat(width), "x".repeat(width), "─".repeat(width)],
        handleMouse: (event: TuiMouseEvent) => void clicks.push(event),
        invalidate() {},
    };
    const container = new Container();
    container.addChild(editor as unknown as Component);
    const document = new Container();
    document.addChild(new Text("HEADER", 0, 0));
    document.addChild(new Text("PI NOTICE", 0, 0));
    const footer = new Text("PIE", 0, 0);
    const status = { focus: editor as unknown, isFree: true };
    let overlays = 0;
    const tui = {
        children: [document, container, new Container(), footer],
        terminal: { rows: 40, columns: columnCount },
        viewportTop: 0,
        requestRender() {},
        getFocusedComponent: () => status.focus,
        showOverlay() {
            overlays++;
            return { hide: () => void overlays--, setHidden() {}, getBounds: () => undefined };
        },
    };
    const keys: Function[] = [];
    const theme = {
        fg: (_c: string, t: string) => t,
        getThinkingBorderColor: () => (t: string) => t,
    };
    const ctx = {
        mode: "tui",
        isIdle: () => status.isFree,
        sessionManager: { getEntries: () => (messages ? [{ type: "message" }] : []) },
        ui: {
            theme,
            // Below the chat, the mode takes 6 columns.
            setFooter: (f: Function) =>
                void f(tui, theme, { getExtensionStatuses: () => new Map([[MODE_STATUS, "manual"]]) }),
            onTerminalInput: (f: Function) => void keys.push(f),
            custom: (f: Function) => void f(tui, theme, {}, () => {}),
        },
    };
    const callIt = (name: string, data: object = {}) => handlers.get(name)?.forEach((f) => f(data, ctx));
    if (withCard) {
        emitNotice(ZONES_EVENT, { origin: "start", zones: [{ id: "mascot", row: 10, col: 20, width: 14, height: 7 }] });
    }
    return {
        begin: (reason = "startup") => callIt("session_start", { reason }),
        callIt,
        emitNotice,
        key: (data: string) => keys.map((f) => f(data)).find((r) => r),
        down: () => [container, tui.children[2]!, footer].flatMap((c) => c.render(columnCount)),
        up: () => document.render(columnCount).map((l) => l.trim()),
        statuses: () => notices.filter((a) => a.event === CHAT_EVENT).map((a) => a.data),
        zones: () => notices.findLast((a) => a.event === ZONES_EVENT)!.data,
        overlays: () => overlays,
        container,
        status,
        clicks,
        editor,
        terminal: tui.terminal,
    };
}

function withClock(t: TestContext) {
    const clock = fakeClock(t);
    return (ms = 1000) => clock.tick(ms);
}

const hasMini = (lines: string[]) => lines.some((l) => l.includes(MINI_ROW));

test("the cover hides the chat, the footer and pi's notices, without moving anything", () => {
    const p = prepare();
    p.begin();
    assert.deepEqual(p.statuses().map((e) => e.status), ["cover"]);
    assert.deepEqual(p.down(), ["", "", "", ""]);
    assert.deepEqual(p.up(), ["HEADER"]);
    // Hidden, it does not receive the mouse either.
    p.container.handleMouse({ type: "click", x: 20, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    assert.equal(p.clicks.length, 0);
});

test("Enter shows the chat, null travels and on arriving is on its left", (t) => {
    const wait = withClock(t);
    const p = prepare();
    p.begin();
    assert.deepEqual(p.key("\r"), { consume: true });
    assert.deepEqual(p.statuses().at(-1), { status: "opening", withEnter: false });
    assert.equal(p.overlays(), 1);
    assert.match(p.down()[0]!, /^ {10}╭─+╮$/);
    assert.ok(!hasMini(p.down()));
    assert.deepEqual(p.up(), ["HEADER", "PI NOTICE"]);
    wait();
    assert.deepEqual(p.statuses().at(-1), { status: "open", withEnter: true });
    assert.equal(p.overlays(), 0);
    const lines = p.down();
    assert.equal(lines.length, 4);
    assert.match(lines[1]!, new RegExp(`^  ${MINI_ROW}  │ x+ │$`));
    assert.match(lines[3]!, /^   ⠈⠁ ⠉ {3}PIE/);
    // It is no longer the cover: Enter belongs to the chat.
    assert.equal(p.key("\r"), undefined);
});

test("another key opens the chat and goes on its way; exiting does not open it", () => {
    const p = prepare({ withCard: false });
    p.begin();
    assert.equal(p.key("\x04"), undefined);
    assert.equal(p.statuses().at(-1).status, "cover");
    // With a dialog open the keys are its own.
    p.status.focus = {};
    assert.equal(p.key("\r"), undefined);
    assert.equal(p.statuses().at(-1).status, "cover");
    p.status.focus = p.editor;
    assert.equal(p.key("h"), undefined);
    // Without the card on screen there is no trip.
    assert.deepEqual(p.statuses().at(-1), { status: "open", withEnter: false });
});

test("a message sent from outside opens it too", () => {
    const p = prepare({ withCard: false });
    p.begin();
    p.callIt("input");
    assert.equal(p.statuses().at(-1).status, "open");
});

test("no cover if there is a conversation, something written or it is not the startup", () => {
    for (const [options, ratio] of [[{ messages: true }, "startup"], [{ written: "a" }, "startup"], [{}, "new"], [{}, "reload"]] as const) {
        const p = prepare(options);
        p.begin(ratio);
        assert.deepEqual(p.statuses().map((e) => e.status), ["open"]);
        assert.ok(hasMini(p.down()));
    }
});

test("while null is out, its place stays empty and the chat does not move", () => {
    const p = prepare();
    p.begin("new");
    p.emitNotice(NULL_EVENT, { place: "leaving" });
    assert.ok(!hasMini(p.down()));
    assert.match(p.down()[0]!, /^ {10}╭/);
    p.emitNotice(NULL_EVENT, { place: "at-home" });
    assert.ok(hasMini(p.down()));
});

test("with a menu in a panel or a question below, null stays beside the chat", () => {
    const p = prepare();
    p.begin("new");
    const put = (c: Component) => {
        p.container.clear();
        p.container.addChild(c);
    };
    put(new Text("MENU", 0, 0));
    assert.match(p.down()[1]!, /│ x+ │$/);
    assert.ok(hasMini(p.down()));
    assert.ok(!p.down().join("").includes("MENU"));
    // What does not go in a panel, like a permission, is drawn in the chat's place.
    p.status.isFree = false;
    p.callIt("session_shutdown");
    p.begin("new");
    p.container.clear();
    p.container.children.push(new Text("Allow?\nYes\nNo", 0, 0));
    assert.match(p.down()[1]!, new RegExp(`${MINI_ROW}  Yes`));
});

test("the mouse reaches the editor at its column", () => {
    const p = prepare();
    p.begin("new");
    p.down();
    p.container.handleMouse({ type: "click", x: 15, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    // 10 for null, 1 for the border and 1 of space.
    assert.equal(p.clicks[0]?.x, 3);
    p.container.handleMouse({ type: "click", x: 4, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    assert.equal(p.clicks.length, 1);
});

test("says where the chat and null are", () => {
    const p = prepare();
    p.begin("new");
    p.down();
    assert.deepEqual(p.zones(), {
        origin: "chat",
        zones: [
            { id: "editor", row: 36, col: 10, width: 90, height: 3, border: "inside" },
            { id: "null", row: 36, col: 1, width: 7, height: 4 },
            { id: "mode", row: 39, col: 10, width: 6, height: 1 },
        ],
    });
});

test("on a narrow terminal the chat takes the whole width, without null", () => {
    const p = prepare({ columnCount: 50 });
    p.begin("new");
    assert.match(p.down()[0]!, /^╭─{48}╮$/);
    assert.ok(!p.zones().zones.some((z: any) => z.id === "null"));
});

test("on closing the session leaves everything as it was", () => {
    const p = prepare();
    p.begin();
    p.callIt("session_shutdown");
    assert.deepEqual(p.down().map((l) => l.trim()), ["─".repeat(100), "x".repeat(100), "─".repeat(100), "PIE"]);
    assert.deepEqual(p.up(), ["HEADER", "PI NOTICE"]);
});

test("while the agent works, null acts it out and the chat makes room", (t) => {
    const wait = withClock(t);
    const p = prepare();
    p.begin("new");
    p.emitNotice(ACTIVITY_EVENT, { activity: "thinking" });
    const indents = Array.from({ length: 7 }, () => {
        const col = p.down()[0]!.indexOf("╭");
        wait(25);
        return col;
    });
    // Column by column, without jumps.
    assert.deepEqual(indents, [10, 11, 12, 13, 14, 15, 16]);
    const before = p.down().join("\n");
    wait(400);
    assert.notEqual(p.down().join("\n"), before);
    assert.ok(p.down().every((line) => line.trimEnd().length <= 100));
    p.emitNotice(ACTIVITY_EVENT, { activity: undefined });
    wait();
    assert.equal(p.down()[0]!.indexOf("╭"), 10);
    assert.ok(hasMini(p.down()));
});

test("null stays still if the agent asks, and its object does not come out if it does not fit", (t) => {
    const wait = withClock(t);
    const p = prepare();
    p.begin("new");
    p.emitNotice(ACTIVITY_EVENT, { activity: "running" });
    wait();
    assert.ok(!hasMini(p.down()));
    const question = new Text("Allow?\nYes\nNo", 0, 0);
    p.container.children.splice(0, 1, question);
    p.status.focus = question;
    wait();
    assert.match(p.down()[1]!, new RegExp(`${MINI_ROW}  Yes`));

    const narrow = prepare({ columnCount: 60 });
    narrow.begin("new");
    narrow.emitNotice(ACTIVITY_EVENT, { activity: "running" });
    wait();
    assert.equal(narrow.down()[0]!.indexOf("╭"), 10);
    assert.ok(hasMini(narrow.down()));
});

test("on closing the session mid-work the animation ends", (t) => {
    const wait = withClock(t);
    const p = prepare();
    p.begin("new");
    p.emitNotice(ACTIVITY_EVENT, { activity: "connecting" });
    wait();
    p.callIt("session_shutdown");
    p.begin("new");
    wait();
    assert.equal(p.down()[0]!.indexOf("╭"), 10);
});
