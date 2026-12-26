import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import type { Menu } from "../../src/shared/menu.ts";
import { shortcuts } from "../../src/extensions/shortcuts/index.ts";

const F1 = "\x1bOP";
const CTRL_K = "\x0b";
const CTRL_K_REPEATED = "\x1b[107;5:2u";
const CTRL_K_RELEASED = "\x1b[107;5:3u";

afterEach(() => setLanguage("en"));

function prepare(mode = "tui") {
    const eventList = new Map<string, Function>();
    let key: Function | undefined;
    let menu: Menu | undefined;
    let openOnes = 0;
    const fromPi: string[] = [];
    const pressedOnes: string[] = [];
    const editor = {
        actionHandlers: new Map(),
        getText: () => "",
        setText() {},
        onSubmit: (text: string) => void fromPi.push(text),
    };
    const status = { focus: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    const tui = { mode: "fullscreen", terminal: { rows: 60 }, getFocusedComponent: () => status.focus, handleTerminalInput: (d: string) => pressedOnes.push(d) };
    const ctx = {
        mode,
        ui: {
            notify: (message: string) => assert.fail(message),
            onTerminalInput: (f: Function) => (key = f),
            custom: (create: Function, options?: { overlayOptions?: unknown }) =>
                new Promise((resolveIt) => {
                    const created = create(tui, theme, undefined, (value: unknown) => {
                        menu = undefined;
                        resolveIt(value);
                    });
                    if (options?.overlayOptions) {
                        menu = created;
                        openOnes++;
                    }
                }),
        },
    };
    shortcuts({
        on: (event: string, f: Function) => eventList.set(event, f),
    } as unknown as ExtensionAPI);
    eventList.get("session_start")!({}, ctx);
    return {
        status,
        editor,
        fromPi,
        menu: () => menu,
        openOnes: () => openOnes,
        press: (data: string) => key?.(data),
        listener: () => key !== undefined,
        pressedOnes,
        terminate: () => eventList.get("session_shutdown")!({}, ctx),
    };
}

test("ctrl+k y f1 abren y cierran el panel, en el idioma actual", async () => {
    const t = prepare();
    for (const [language, text, open, close] of [
        ["en", /earch shortcuts[^]*Command menu +ctrl\+p[^]*Keyboard shortcuts +ctrl\+k, f1/, CTRL_K, F1],
        ["es", /uscar atajos[^]*Menú de comandos +ctrl\+p/, F1, CTRL_K],
        ["es", /uscar atajos/, CTRL_K, "\x1b"],
    ] as const) {
        setLanguage(language);
        assert.deepEqual(t.press(open), { consume: true });
        t.menu()!.handleInput(CTRL_K_REPEATED);
        assert.match(t.menu()!.render(66).join("\n"), text);
        t.menu()!.handleInput(close);
        assert.equal(t.menu(), undefined);
        await setTimeout(0);
    }
    assert.equal(t.openOnes(), 3);
    assert.deepEqual(t.pressedOnes, []);
});

test("/hotkeys abre el panel en lugar de la lista de Pi", () => {
    const t = prepare();
    assert.equal(t.press("\r"), undefined);
    t.editor.onSubmit("hola");
    t.editor.onSubmit("/hotkeys");
    assert.ok(t.menu());
    assert.deepEqual(t.fromPi, ["hola"]);
});

test("enter o un clic cierran el panel y ejecutan el atajo; tab no", async () => {
    const t = prepare();
    t.press(CTRL_K);
    t.menu()!.handleInput("\t");
    for (const letter of "undo") {
        t.menu()!.handleInput(letter);
    }
    t.menu()!.handleInput("\r");
    assert.equal(t.menu(), undefined);
    await setTimeout(0);
    assert.deepEqual(t.pressedOnes.splice(0), ["\x1b[45;5u"]);

    t.press(CTRL_K);
    const y = t.menu()!.render(66).findIndex((l) => l.includes("Send message"));
    t.menu()!.handleMouse({ type: "click", button: "left", y } as TuiMouseEvent);
    await setTimeout(0);
    assert.deepEqual(t.pressedOnes, ["\x1b[13;1u"]);
});

test("al cerrar la sesión, /hotkeys vuelve a ser de Pi", () => {
    const t = prepare();
    t.press("a");
    t.terminate();
    t.editor.onSubmit("/hotkeys");
    assert.deepEqual(t.fromPi, ["/hotkeys"]);
});

test("no hace nada con otro menú delante ni fuera de la interfaz", () => {
    const t = prepare();
    t.status.focus = { render: () => [] };
    assert.equal(t.press(CTRL_K), undefined);
    assert.equal(t.menu(), undefined);
    assert.equal(prepare().press(CTRL_K_RELEASED), undefined);
    assert.equal(prepare("print").listener(), false);
});
