import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../src/shared/zones.ts";
import { welcome } from "../../src/extensions/welcome/index.ts";

const ENTER = "\r";
const ESCAPE = "\u001b";

// The welcome notes in qode.json that it was already seen: never in the user's.
const folder = mkdtempSync(join(tmpdir(), "qode-bienvenida-"));
const settings = join(folder, "qode.json");
process.env["PI_CODING_AGENT_DIR"] = folder;
beforeEach(() => rmSync(settings, { force: true }));
after(() => rmSync(folder, { recursive: true }));

function open({ mode = "tui", rows = 34, columnCount = 110, messages = false, model = true } = {}) {
    const handlers = new Map<string, Function>();
    const subscribers = new Map<string, Function>();
    const commands = new Map<string, any>();
    const notices: string[] = [];
    // Where the welcome says null is, in order.
    const places: string[] = [];
    // A hidden overlay (the balloon while the mascot travels) is still open.
    const overlays: { open: () => boolean; render: () => string[]; options: any }[] = [];
    let controller: any;
    let result: Promise<unknown> | undefined;

    welcome({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        events: {
            on: (event: string, fn: Function) => subscribers.set(event, fn),
            emit: (event: string, data: any) =>
                event === NULL_EVENT && places.push(data.place),
        },
        registerCommand: (name: string, options: unknown) => commands.set(name, options),
    } as unknown as ExtensionAPI);

    const tui = {
        terminal: { rows: rows, columns: columnCount },
        viewportTop: 0,
        requestRender() {},
        showOverlay(component: any, options: any) {
            let removed = false;
            overlays.push({
                open: () => !removed,
                render: () => component.render(options.width),
                options,
            });
            return {
                hide: () => (removed = true),
                setHidden() {},
            };
        },
    };
    const ctx = {
        mode,
        model: model ? MODEL : NO_MODEL,
        sessionManager: {
            getEntries: () => (messages ? [{ type: "message" }] : []),
        },
        ui: {
            theme: { fg: (_color: string, text: string) => text },
            notify: (text: string) => notices.push(text),
            custom: (create: Function) =>
                (result = new Promise((terminate) => {
                    controller = create(tui, {}, {}, terminate);
                })),
        },
    };

    return {
        // Opens the session and the user comes in from the cover.
        begin: (withEnter = true) => {
            handlers.get("session_start")?.({}, ctx);
            subscribers.get(CHAT_EVENT)!({ status: "opening" });
            assert.equal(result, undefined);
            subscribers.get(CHAT_EVENT)!({ status: "open", withEnter });
        },
        closeSession: () => handlers.get("session_shutdown")?.({}, ctx),
        zones: (origin: string, zones: unknown[]) =>
            subscribers.get(ZONES_EVENT)!({ origin, zones }),
        key: (data: string) => controller.handleInput(data),
        command: (name: string) => commands.get(name).handler("", ctx),
        openOnes: () => overlays.filter((o) => o.open()),
        text: () => overlays.filter((o) => o.open()).flatMap((o) => o.render()).join("\n"),
        result: () => result,
        notices,
        places,
        scroll: (lines: number) => (tui.viewportTop = lines),
    };
}

const MODEL = { id: "model-a", provider: "a", api: "a" };
// The filler one pi sets without a session signed in.
const NO_MODEL = { id: "unknown", provider: "unknown", api: "unknown" };

const BAR = [
    { id: "qode", row: 0, col: 1, width: 4, height: 1 },
    { id: "folder", row: 0, col: 8, width: 10, height: 1 },
    { id: "model", row: 0, col: 21, width: 7, height: 1 },
];
const START = [
    { id: "logo", row: 10, col: 26, width: 58, height: 8 },
    { id: "shortcut:commands", row: 19, col: 32, width: 10, height: 1 },
];
const CHAT = [
    { id: "editor", row: 30, col: 10, width: 100, height: 3, border: "inside" },
    { id: "null", row: 30, col: 1, width: 7, height: 4 },
];

// Simulated clocks: the mascot takes a while to travel from one place to another.
function withClock(t: TestContext) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    return (ms = 1000) => t.mock.timers.tick(ms);
}

test("comes out of its place, goes through the zones there are framing them and returns", async (t) => {
    const wait = withClock(t);
    const opened = open();
    opened.zones("bar", BAR);
    opened.zones("start", START);
    opened.zones("chat", CHAT);
    opened.begin();
    assert.deepEqual(opened.places, ["leaving"]);
    wait();
    assert.deepEqual(opened.places, ["leaving", "outside"]);
    assert.match(opened.text(), /I'm null, qode\.cli's pet/);
    assert.match(opened.text(), /1\/7/);
    // The logo is pointed at without a frame: there are only the mascot and the balloon.
    assert.equal(opened.openOnes().length, 2);

    opened.key(ENTER);
    // The frame of "qode" on row 0: the sides and the bottom of the pocket.
    assert.match(opened.text(), /╰────╯/);
    // With no branch or changed file, after "qode" comes the folder.
    opened.key(ENTER);
    assert.match(opened.text(), /The folder qode\.cli works in/);
    opened.key("\u001b[D");
    assert.match(opened.text(), /This is the top bar/);

    for (let i = 0; i < 6; i++) {
        opened.key(ENTER);
    }
    assert.deepEqual(opened.places, ["leaving", "outside", "returning"]);
    // While it returns, the keys do nothing.
    opened.key(ESCAPE);
    opened.key("\u001b[D");
    assert.deepEqual(opened.places, ["leaving", "outside", "returning"]);
    wait();
    assert.deepEqual(opened.places, ["leaving", "outside", "returning", "at-home"]);
    assert.equal(await opened.result(), true);
    assert.equal(opened.openOnes().length, 0);
});

test("Esc also takes it back and removes everything it drew", async (t) => {
    const wait = withClock(t);
    const opened = open();
    opened.zones("bar", BAR);
    opened.zones("start", START);
    opened.zones("chat", CHAT);
    opened.begin();
    wait();
    opened.key(ENTER);
    assert.ok(opened.openOnes().length > 2);
    opened.key(ESCAPE);
    wait();
    assert.equal(await opened.result(), true);
    assert.equal(opened.openOnes().length, 0);
    assert.equal(opened.places.at(-1), "at-home");
});

test("without room beside the chat, Esc closes at once", async () => {
    const opened = open();
    opened.zones("bar", BAR);
    opened.zones("start", []);
    opened.begin();
    opened.key(ENTER);
    assert.ok(opened.openOnes().length > 2);
    opened.key(ESCAPE);
    assert.equal(await opened.result(), true);
    assert.equal(opened.openOnes().length, 0);
    assert.deepEqual(opened.places, ["outside", "at-home"]);
});

test("only starts by itself the first time, and if Enter was used to come in", async () => {
    const noEnter = open();
    noEnter.begin(false);
    assert.equal(noEnter.result(), undefined);

    const first = open();
    first.begin();
    first.key(ESCAPE);
    await first.result();
    assert.deepEqual(JSON.parse(readFileSync(settings, "utf8")), { tourSeen: true });

    const second = open();
    second.begin();
    assert.equal(second.result(), undefined);
});

test("if qode is closed halfway through the welcome, it does not count as seen", async () => {
    const opened = open();
    opened.begin();
    opened.closeSession();
    await opened.result();
    assert.throws(() => readFileSync(settings));
});

test("with a damaged qode.json the welcome can be seen and it is not touched", async () => {
    writeFileSync(settings, "{broken");
    const opened = open();
    opened.begin();
    opened.key(ESCAPE);
    assert.equal(await opened.result(), true);
    assert.equal(readFileSync(settings, "utf8"), "{broken");
});

test("/welcome repeats it; with a conversation it does not use the start card", async (t) => {
    const wait = withClock(t);
    const opened = open({ messages: true });
    opened.zones("bar", BAR);
    opened.zones("start", START);
    opened.zones("chat", CHAT);
    const end = opened.command("welcome");
    assert.match(opened.text(), /1\/7/);
    opened.key(ESCAPE);
    wait();
    await end;
    assert.deepEqual(opened.notices, []);
    assert.equal(opened.places.at(-1), "at-home");
});

test("if pi scrolls the header, the frames follow and what is not seen is skipped", (t) => {
    const wait = withClock(t);
    const opened = open();
    opened.zones("start", START);
    opened.zones("chat", CHAT);
    opened.begin();
    wait();
    opened.key(ENTER);
    // The tallest frame: its top line goes one row above the shortcuts.
    const up = () =>
        opened.openOnes().find((o) => o.render()[0]?.startsWith("╭──────────╮"))?.options.row;
    wait();
    assert.equal(up(), 18);
    // The notices arrive with the welcome open.
    opened.scroll(8);
    wait();
    assert.equal(up(), 10);

    // With the shortcuts off screen only the fixed steps, the chat and the one telling the
    // shortcuts from it remain.
    opened.scroll(25);
    opened.key("\u001b[D");
    wait();
    assert.match(opened.text(), /1\/4/);
});

test("/welcome warns if the terminal is too small", async () => {
    const opened = open({ rows: 10, columnCount: 40 });
    await opened.command("welcome");
    assert.match(opened.notices[0] ?? "", /at least 60×20/);
});

test("on closing the session removes the welcome without waiting and null stays in its place", async () => {
    const opened = open();
    opened.zones("bar", BAR);
    opened.zones("start", START);
    opened.zones("chat", CHAT);
    opened.begin();
    opened.closeSession();
    assert.equal(await opened.result(), true);
    assert.equal(opened.openOnes().length, 0);
    assert.deepEqual(opened.places, ["leaving", "at-home"]);
});

const CONSUMPTION = [
    { id: "context", row: 0, col: 60, width: 15, height: 1 },
    { id: "cost", row: 0, col: 78, width: 6, height: 1 },
    { id: "speed", row: 0, col: 87, width: 7, height: 1 },
];
const USAGE = { id: "usage", row: 0, col: 97, width: 20, height: 1 };

test("explains the context, the cost, the speed and the usage, even if the usage arrives halfway", () => {
    const opened = open();
    opened.zones("bar", [...BAR, ...CONSUMPTION]);
    opened.begin();
    const next = (text: RegExp) => {
        opened.key(ENTER);
        assert.match(opened.text(), text);
    };
    next(/top bar/);
    next(/The folder/);
    next(/The AI model/);
    next(/The context:/);
    next(/What this conversation costs/);
    next(/tokens .* per second/s);
    next(/if your provider reports it/);
    const counter = () => opened.text().match(/\d+\/\d+/)![0];
    assert.equal(counter(), "8/9");
    // The provider replies: it goes on to explain it, without losing count.
    opened.zones("bar", [...BAR, ...CONSUMPTION, USAGE]);
    assert.match(opened.text(), /What you've used/);
    assert.equal(counter(), "8/9");
    next(/type \/welcome/);
});

test("without a model says how to connect one and what will be seen then", () => {
    const opened = open({ model: false });
    opened.zones("bar", BAR);
    opened.begin();
    for (let i = 0; i < 3; i++) {
        opened.key(ENTER);
    }
    assert.match(opened.text(), /\/login/);
    assert.match(opened.text(), /4\/5/);
});
