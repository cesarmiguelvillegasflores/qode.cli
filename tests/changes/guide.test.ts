import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { File } from "../../src/shared/changes.ts";
import { setLanguage } from "../../src/shared/language.ts";
import { APPEARANCE_DURATION } from "../../src/shared/null/appearance.ts";
import type { Ask } from "../../src/extensions/changes/query.ts";
import { Guide } from "../../src/extensions/changes/guide.ts";
import { MemoryEntry } from "../../src/extensions/changes/recall.ts";
import { View } from "../../src/extensions/changes/view.ts";

afterEach(() => setLanguage("en"));

const ENTER = "\r";
const ESC = "\x1b";
const CTRL_N = "\x0e";
const LEFT = "\x1b[D";
const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    bold: (text: string) => text,
} as unknown as Theme;
const A: File = { path: "a.ts", kind: "modified", more: 1, less: 1 };
const DIFF = ["@@ -1,3 +1,3 @@", " one", "-two", "+TWO", " three"];

const ticking = () => new Promise((follow) => setImmediate(follow));

// A model that replies what it is given.
function model() {
    const asks: (Ask & { signal: AbortSignal })[] = [];
    let queue: (string | Error | undefined)[] = [];
    let announce = () => {};
    return {
        asks,
        say: async (...chunks: (string | Error | undefined)[]) => {
            queue.push(...chunks);
            announce();
            await ticking();
            await ticking();
        },
        query(requested: Ask, signal: AbortSignal) {
            asks.push({ ...requested, signal });
            queue = [];
            return (async function* () {
                for (;;) {
                    while (queue.length === 0) {
                        await new Promise<void>((follow) => (announce = follow));
                    }
                    const chunk = queue.shift();
                    if (chunk === undefined) return;
                    if (chunk instanceof Error) throw chunk;
                    yield chunk;
                }
            })();
        },
    };
}

async function prepare({ greet = false, noModel = false, rows = 30, columnCount = 100, file = A, diff = DIFF, memoryEntry = new MemoryEntry() } = {}) {
    const overlays: any[] = [];
    const tui = {
        terminal: { rows: rows, columns: columnCount },
        children: [],
        requestRender() {},
        showOverlay(component: any, options: any) {
            const overlay = { component, options, open: true, isHidden: false };
            overlays.push(overlay);
            return { hide: () => (overlay.open = false), setHidden: (v: boolean) => (overlay.isHidden = v) };
        },
    } as unknown as TUI;
    const ai = model();
    const status = { greetings: 0, closed: false };
    let guide!: Guide;
    const view = new View({
        trees: [{ name: "r", branch: "main", changes: { root: "/r", base: "x", files: [file] } }],
        openEditor: async () => "no",
        reread: async () => undefined,
        readDiff: async () => (file.opaque ? undefined : diff),
        colorize: () => [],
        copy: () => {},
        createGuide: (host) =>
            (guide = new Guide(
                {
                    tui,
                    topic: () => theme,
                    greet,
                    onGreet: () => void status.greetings++,
                    query: (requested, signal) => (noModel ? undefined : ai.query(requested, signal)),
                    requestsOf: () => [],
                    memoryEntry,
                },
                host,
            )),
        theme,
        terminalRows: () => rows,
        border: (text) => text,
        redraw: () => {},
        openLazygit: () => {},
        openInItsOwn: () => {},
        alwaysInItsOwn: () => false,
        close: () => (status.closed = true),
    });
    const see = () => view.render(columnCount).map(stripTerminalSequences).join("\n");
    see();
    guide.appear();
    // The scene's clock, without really waiting.
    let now = Date.now();
    const pass = async (ms: number) => {
        now += ms;
        (guide as any).scene?.update(now);
        await ticking();
        (guide as any).scene?.update(now);
    };
    await pass(0);
    const openOnes = () => overlays.filter((o) => o.open);
    const balloon = async () => {
        see();
        await pass(3000);
        await pass(3000);
        return openOnes()
            .filter((o) => !o.isHidden)
            .flatMap((o) => o.component.render(o.options.width) as string[])
            .map(stripTerminalSequences)
            .join("\n");
    };
    return {
        ...ai, view, guide: () => guide, status, see, pass, openOnes, balloon,
        press: async (...keys: string[]) => {
            for (const key of keys) {
                view.handleInput(key);
                await ticking();
            }
        },
        close: () => view.dispose(),
    };
}

test("appears in a spiral, greets once and returns to its place with any key, which also works", async () => {
    const v = await prepare({ greet: true });
    assert.equal((v.guide() as any).scene.appearing, true);
    assert.equal(v.status.greetings, 0);
    await v.pass(APPEARANCE_DURATION + 100);
    assert.match(await v.balloon(), /Boo!/);
    (v.guide() as any).status.from -= 5000;
    await v.press(ENTER);
    assert.equal(v.status.greetings, 1);
    // Enter already went to the file.
    assert.match(v.see(), /e edit/);
    await v.pass(5000);
    await v.pass(5000);
    assert.equal(v.openOnes().length, 0);
    assert.match(v.see(), /Ask null[^]*ctrl\+n/);
    v.close();
});

test("explains in clouds that keep arriving, highlights their rows and advances at your pace", async () => {
    const v = await prepare();
    await v.press(CTRL_N);
    assert.match(await v.balloon(), /Let me take a look/);
    assert.match(v.asks[0]!.message, /2 - two\n3 \+ TWO/);
    await v.say("[-] Summary.\n");
    assert.match(await v.balloon(), /Summary\.[^]*thinking[^]*1\/…/);
    // There are no more yet.
    await v.press(ENTER);
    await v.say("[2-3] Goes uppercase.", undefined);
    assert.match(await v.balloon(), /Summary\.[^]*enter next[^]*1\/2/);
    await v.press(ENTER);
    assert.match(await v.balloon(), /Goes uppercase\.[^]*p ask me[^]*2\/2/);
    assert.match(v.see(), /2▌- two[^]*2▌\+ TWO/);
    assert.doesNotMatch(v.see(), /▌ {2}one/);
    await v.press(LEFT);
    assert.match(await v.balloon(), /Summary/);
    await v.press(ESC);
    assert.doesNotMatch(v.see(), /2▌/);
    assert.equal(v.status.closed, false);
    // Again, without asking for it again.
    await v.press(CTRL_N);
    assert.match(await v.balloon(), /Summary/);
    assert.equal(v.asks.length, 1);
    v.close();
    assert.equal(v.openOnes().length, 0);
});

test("explains the selection", async () => {
    const v = await prepare();
    await v.press(ENTER, "\x1b[1;2B");
    assert.match(v.see(), /ctrl\+n explain selection/);
    await v.press(CTRL_N);
    assert.match(v.asks[0]!.message, /rows 2-2\./);
    v.close();
});

test("at the end one can ask it, and the answer arrives the same way", async () => {
    const v = await prepare();
    await v.press(CTRL_N);
    await v.say("[2] Changes.", undefined);
    await v.press("p");
    const balloon = v.openOnes().at(-1)!;
    for (const key of ["w", "h", "y", ENTER]) {
        balloon.component.handleInput(key);
    }
    await ticking();
    assert.equal(balloon.open, false);
    assert.match(v.asks[1]!.message, /Changes\.[^]*question about it: why$/);
    await v.say("[-] Just because.", undefined);
    assert.match(await v.balloon(), /Just because\./);
    v.close();
});

test("Esc cancels what it was asking for, and so does closing the view", async () => {
    const v = await prepare();
    await v.press(CTRL_N, ESC);
    assert.equal(v.asks[0]!.signal.aborted, true);
    await v.say("[-] Late.", undefined);
    assert.equal(v.guide().talking, false);
    await v.press(CTRL_N);
    v.close();
    assert.equal(v.asks[1]!.signal.aborted, true);
    assert.equal(v.openOnes().length, 0);
});

test("if it fails it says so and retries; without a model it says how to set one", async () => {
    const v = await prepare();
    await v.press(CTRL_N);
    await v.say(new Error("no network"));
    assert.match(await v.balloon(), /no network/);
    await v.press(ENTER);
    assert.equal(v.asks.length, 2);
    await v.say(undefined);
    assert.match(await v.balloon(), /the model didn't/);
    v.close();
    const without = await prepare({ noModel: true });
    await without.press(CTRL_N);
    assert.match(await without.balloon(), /\/login/);
    await without.press(ENTER);
    assert.equal(without.guide().talking, false);
    without.close();
});

test("a click on the view ends the explanation, and what is not seen is not explained", async () => {
    const v = await prepare();
    await v.press(CTRL_N);
    v.view.handleMouse({ type: "press", button: "left", x: 60, y: 4, height: 30 } as TuiMouseEvent);
    assert.equal(v.guide().talking, false);
    v.close();
    const opaque = await prepare({ file: { ...A, opaque: true } });
    await opaque.press(CTRL_N);
    assert.match(opaque.see(), /null can't explain this file/);
    opaque.close();
});

test("on small terminals nothing leaves the screen, and without its own place it dissolves on ending", async () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const [columnCount, rows] of [[200, 50], [81, 18], [60, 16], [30, 10]] as const) {
            const v = await prepare({ columnCount, rows, greet: true });
            await v.pass(5000);
            await v.press(CTRL_N);
            await v.say(`[2-3] ${"larga ".repeat(30)}\n`, undefined);
            await v.balloon();
            for (const line of v.view.render(columnCount)) {
                assert.equal(visibleWidth(line), columnCount);
            }
            await v.press(ESC);
            for (let i = 0; i < 4; i++) {
                await v.pass(2000);
            }
            assert.equal(v.openOnes().length, 0, `${columnCount}x${rows}`);
            v.close();
        }
    }
});

test("after the first time it is already in its place, without a spiral", async () => {
    const v = await prepare();
    assert.equal(v.openOnes().length, 0);
    assert.match(v.see(), /Ask null/);
    v.close();
    // Where it has no room, it comes and goes without it.
    const narrowOne = await prepare({ columnCount: 60, rows: 16 });
    await narrowOne.press(CTRL_N);
    assert.equal((narrowOne.guide() as any).scene.appearing, false);
    await narrowOne.press(ESC);
    assert.equal(narrowOne.openOnes().length, 0);
    narrowOne.close();
});

test("a selection without content is not explained, and the n key no longer does anything", async () => {
    const v = await prepare({ diff: ["@@ -1 +1,4 @@", "+", "+   ", "+something", " three"] });
    await v.press(ENTER, "n");
    assert.equal(v.asks.length, 0);
    assert.match(v.see(), /ctrl\+n explain file/);
    await v.press("\x1b[1;2B", "\x1b[1;2B");
    assert.doesNotMatch(v.see(), /ctrl\+n explain/);
    await v.press(CTRL_N);
    assert.match(v.see(), /no code in the selection/);
    assert.equal(v.asks.length, 0);
    // With one more line there is something to explain.
    await v.press("\x1b[1;2B", CTRL_N);
    assert.match(v.asks[0]!.message, /rows 1-3\./);
    v.close();
});

test("on reopening the changes it repeats what was already explained without spending, unless it changed", async () => {
    const memoryEntry = new MemoryEntry();
    const first = await prepare({ memoryEntry });
    await first.press(CTRL_N);
    await first.say("[-] The usual.\n", undefined);
    await first.press(ESC);
    first.close();

    const second = await prepare({ memoryEntry, file: { ...A } });
    await second.press(CTRL_N);
    assert.match(await second.balloon(), /The usual/);
    assert.equal(second.asks.length, 0);
    second.close();

    const changed = await prepare({ memoryEntry, diff: ["@@ -1,3 +1,3 @@", " one", "-two", "+OTHER", " three"] });
    await changed.press(CTRL_N);
    assert.equal(changed.asks.length, 1);
    // Half done is not remembered.
    await changed.say("[-] Starts.\n");
    await changed.press(ESC, CTRL_N);
    assert.equal(changed.asks.length, 2);
    changed.close();

    setLanguage("es");
    const translated = await prepare({ memoryEntry });
    await translated.press(CTRL_N);
    assert.equal(translated.asks.length, 1);
    translated.close();
});
