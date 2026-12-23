import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import type { Menu } from "../../src/comun/menu.ts";
import { atajos } from "../../src/extensiones/atajos/index.ts";

const F1 = "\x1bOP";

afterEach(() => ponerIdioma("en"));

function preparar(mode = "tui") {
    const eventos = new Map<string, Function>();
    let atajo: { tecla: string; handler: Function } | undefined;
    let tecla: Function | undefined;
    let menu: Menu | undefined;
    let abiertos = 0;
    const dePi: string[] = [];
    const editor = {
        actionHandlers: new Map(),
        getText: () => "",
        setText() {},
        onSubmit: (texto: string) => void dePi.push(texto),
    };
    const estado = { foco: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    const tui = { mode: "fullscreen", terminal: { rows: 40 }, getFocusedComponent: () => estado.foco };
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
        registerShortcut: (tecla: string, { handler }: { handler: Function }) =>
            (atajo = { tecla, handler }),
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
        f1: () => {
            assert.equal(atajo!.tecla, "f1");
            atajo!.handler(ctx);
        },
        terminar: () => eventos.get("session_shutdown")!({}, ctx),
    };
}

test("f1 abre el panel en el idioma actual; f1 y escape lo cierran", async () => {
    const t = preparar();
    for (const [idioma, texto, cerrar] of [
        ["en", /earch shortcuts[^]*Command menu +ctrl\+p/, F1],
        ["es", /uscar atajos[^]*Menú de comandos +ctrl\+p/, "\x1b"],
    ] as const) {
        ponerIdioma(idioma);
        t.f1();
        t.f1();
        assert.match(t.menu()!.render(66).join("\n"), texto);
        t.menu()!.handleInput(cerrar);
        assert.equal(t.menu(), undefined);
        await setTimeout(0);
    }
    assert.equal(t.abiertos(), 2);
});

test("/hotkeys abre el panel en lugar de la lista de Pi", () => {
    const t = preparar();
    assert.equal(t.pulsar("\r"), undefined);
    t.editor.onSubmit("hola");
    t.editor.onSubmit("/hotkeys");
    assert.ok(t.menu());
    assert.deepEqual(t.dePi, ["hola"]);
});

test("es de consulta: enter, tab y un clic no lo cierran", () => {
    const t = preparar();
    t.f1();
    t.menu()!.handleInput("\r");
    t.menu()!.handleInput("\t");
    const y = t.menu()!.render(66).findIndex((l) => l.includes("Keyboard shortcuts"));
    t.menu()!.handleMouse({ type: "click", button: "left", y } as TuiMouseEvent);
    assert.ok(t.menu());
    assert.match(t.menu()!.render(66)[y]!, /▌/);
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
    t.f1();
    assert.equal(t.menu(), undefined);
    assert.equal(preparar("print").escucha(), false);
});
