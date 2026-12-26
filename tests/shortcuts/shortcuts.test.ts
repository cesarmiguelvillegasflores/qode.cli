import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/shared/language.ts";
import type { Menu } from "../../src/shared/menu.ts";
import { atajos } from "../../src/extensions/shortcuts/index.ts";

const F1 = "\x1bOP";
const CTRL_K = "\x0b";
const CTRL_K_REPETIDA = "\x1b[107;5:2u";
const CTRL_K_SOLTADA = "\x1b[107;5:3u";

afterEach(() => ponerIdioma("en"));

function preparar(mode = "tui") {
    const eventos = new Map<string, Function>();
    let tecla: Function | undefined;
    let menu: Menu | undefined;
    let abiertos = 0;
    const dePi: string[] = [];
    const pulsadas: string[] = [];
    const editor = {
        actionHandlers: new Map(),
        getText: () => "",
        setText() {},
        onSubmit: (texto: string) => void dePi.push(texto),
    };
    const estado = { foco: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    const tui = { mode: "fullscreen", terminal: { rows: 60 }, getFocusedComponent: () => estado.foco, handleTerminalInput: (d: string) => pulsadas.push(d) };
    const ctx = {
        mode,
        ui: {
            notify: (mensaje: string) => assert.fail(mensaje),
            onTerminalInput: (f: Function) => (tecla = f),
            custom: (crear: Function, opciones?: { overlayOptions?: unknown }) =>
                new Promise((resolver) => {
                    const creado = crear(tui, theme, undefined, (valor: unknown) => {
                        menu = undefined;
                        resolver(valor);
                    });
                    if (opciones?.overlayOptions) {
                        menu = creado;
                        abiertos++;
                    }
                }),
        },
    };
    atajos({
        on: (evento: string, f: Function) => eventos.set(evento, f),
    } as unknown as ExtensionAPI);
    eventos.get("session_start")!({}, ctx);
    return {
        estado,
        editor,
        dePi,
        menu: () => menu,
        abiertos: () => abiertos,
        pulsar: (datos: string) => tecla?.(datos),
        escucha: () => tecla !== undefined,
        pulsadas,
        terminar: () => eventos.get("session_shutdown")!({}, ctx),
    };
}

test("ctrl+k y f1 abren y cierran el panel, en el idioma actual", async () => {
    const t = preparar();
    for (const [idioma, texto, abrir, cerrar] of [
        ["en", /earch shortcuts[^]*Command menu +ctrl\+p[^]*Keyboard shortcuts +ctrl\+k, f1/, CTRL_K, F1],
        ["es", /uscar atajos[^]*Menú de comandos +ctrl\+p/, F1, CTRL_K],
        ["es", /uscar atajos/, CTRL_K, "\x1b"],
    ] as const) {
        ponerIdioma(idioma);
        assert.deepEqual(t.pulsar(abrir), { consume: true });
        t.menu()!.handleInput(CTRL_K_REPETIDA);
        assert.match(t.menu()!.render(66).join("\n"), texto);
        t.menu()!.handleInput(cerrar);
        assert.equal(t.menu(), undefined);
        await setTimeout(0);
    }
    assert.equal(t.abiertos(), 3);
    assert.deepEqual(t.pulsadas, []);
});

test("/hotkeys abre el panel en lugar de la lista de Pi", () => {
    const t = preparar();
    assert.equal(t.pulsar("\r"), undefined);
    t.editor.onSubmit("hola");
    t.editor.onSubmit("/hotkeys");
    assert.ok(t.menu());
    assert.deepEqual(t.dePi, ["hola"]);
});

test("enter o un clic cierran el panel y ejecutan el atajo; tab no", async () => {
    const t = preparar();
    t.pulsar(CTRL_K);
    t.menu()!.handleInput("\t");
    for (const letra of "undo") {
        t.menu()!.handleInput(letra);
    }
    t.menu()!.handleInput("\r");
    assert.equal(t.menu(), undefined);
    await setTimeout(0);
    assert.deepEqual(t.pulsadas.splice(0), ["\x1b[45;5u"]);

    t.pulsar(CTRL_K);
    const y = t.menu()!.render(66).findIndex((l) => l.includes("Send message"));
    t.menu()!.handleMouse({ type: "click", button: "left", y } as TuiMouseEvent);
    await setTimeout(0);
    assert.deepEqual(t.pulsadas, ["\x1b[13;1u"]);
});

test("al cerrar la sesión, /hotkeys vuelve a ser de Pi", () => {
    const t = preparar();
    t.pulsar("a");
    t.terminar();
    t.editor.onSubmit("/hotkeys");
    assert.deepEqual(t.dePi, ["/hotkeys"]);
});

test("no hace nada con otro menú delante ni fuera de la interfaz", () => {
    const t = preparar();
    t.estado.foco = { render: () => [] };
    assert.equal(t.pulsar(CTRL_K), undefined);
    assert.equal(t.menu(), undefined);
    assert.equal(preparar().pulsar(CTRL_K_SOLTADA), undefined);
    assert.equal(preparar("print").escucha(), false);
});
