import assert from "node:assert/strict";
import { test } from "node:test";
import { ExtensionSelectorComponent, initTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { paneles } from "../../src/extensiones/paneles/index.ts";

initTheme("dark");

const texto = (c: Component | undefined, ancho = 40) => c?.render(ancho).join("\n") ?? "";

function preparar() {
    const editor = {
        actionHandlers: new Map(),
        borderColor: (t: string) => `\x1b[34m${t}\x1b[39m`,
        onSubmit() {},
        render: () => ["EDITOR"],
        invalidate() {},
    };
    const contenedor = new Container();
    contenedor.addChild(editor);
    const terminal = { rows: 30, columns: 120 };
    const estado = { libre: true };
    let abierto: Component | undefined;
    const tui = {
        terminal,
        children: [new Container(), contenedor],
        showOverlay(panel: Component, opciones: { nonCapturing?: boolean }) {
            assert.ok(opciones.nonCapturing);
            abierto = panel;
            return {
                hide: () => void (abierto = undefined),
                getBounds: () => ({ row: 3, col: 21, width: 78, height: 20 }),
            };
        },
    };
    const eventos = new Map<string, Function>();
    // Dónde dice cada panel que está, para la ayuda.
    const zonas: unknown[] = [];
    paneles({
        on: (nombre: string, f: Function) => eventos.set(nombre, f),
        events: { emit: (_e: string, datos: unknown) => void zonas.push(datos) },
    } as unknown as ExtensionAPI);
    const theme = {
        fg: (_c: string, t: string) => t,
        bold: (t: string) => t,
        getThinkingBorderColor: () => (t: string) => `\x1b[90m${t}\x1b[39m`,
        getBgAnsi: (c: string) => (c === "selectedBg" ? "\x1b[42m" : ""),
    };
    const iniciar = (mode = "tui") =>
        eventos.get("session_start")!({}, {
            mode,
            isIdle: () => estado.libre,
            ui: { theme, custom: (f: Function) => void f(tui, theme, {}, () => {}) },
        });
    const poner = (c: Component) => {
        contenedor.clear();
        contenedor.addChild(c);
    };
    return { contenedor, editor, terminal, estado, iniciar, poner, eventos, panel: () => abierto };
}

function menu(lineas: string[]) {
    const recibidos: number[] = [];
    return {
        recibidos,
        lineas,
        render: () => lineas,
        invalidate() {},
        handleInput() {},
        handleMouse: (e: TuiMouseEvent) => {
            recibidos.push(e.y);
            return { handled: true, focus: true };
        },
    };
}

test("el menú sale en el panel y el editor sigue en su sitio", () => {
    const t = preparar();
    t.iniciar();
    t.poner(menu(["────", "Menú", "→ uno", "  dos"]));
    assert.equal(texto(t.contenedor), "EDITOR");
    assert.match(texto(t.panel()), /Menú +esc/);
    assert.match(texto(t.panel()), /\x1b\[42m▌  uno/);
    t.poner(t.editor);
    assert.equal(t.panel(), undefined);
    assert.equal(texto(t.contenedor), "EDITOR");
});

test("un menú que sustituye a otro cierra su panel", () => {
    const t = preparar();
    t.iniciar();
    t.poner(menu(["primero"]));
    t.poner(menu(["segundo"]));
    assert.match(texto(t.panel()), /segundo/);
});

test("lo que se pregunta mientras trabaja el agente se queda abajo", () => {
    const t = preparar();
    t.iniciar();
    const pregunta = () => new ExtensionSelectorComponent("Allow bash?", ["Yes", "No"], () => {}, () => {});
    t.estado.libre = false;
    t.poner(pregunta());
    assert.equal(t.panel(), undefined);
    assert.match(texto(t.contenedor), /Allow bash\?/);
    t.estado.libre = true;
    t.poner(pregunta());
    assert.match(texto(t.panel()), /Allow bash\?/);
});

test("cada línea mide el ancho del panel, que cabe en la terminal", () => {
    const t = preparar();
    t.iniciar();
    t.poner(menu(["Menú", ...Array.from({ length: 40 }, (_, i) => `${i === 30 ? "→" : " "} ${"ñ字".repeat(i)}`)]));
    for (const filas of [5, 12, 30, 60]) {
        t.terminal.rows = filas;
        for (let ancho = 1; ancho <= 90; ancho++) {
            const lineas = t.panel()!.render(ancho);
            assert.ok(lineas.length <= filas);
            assert.ok(lineas.every((linea) => visibleWidth(linea) === ancho), `${ancho}`);
        }
    }
});

test("no encoge al filtrar y mantiene el fondo tras un color", () => {
    const t = preparar();
    t.iniciar();
    const m = menu(["uno", "dos", "→ \x1b[31mtres\x1b[0m."]);
    t.poner(m);
    const alto = t.panel()!.render(40).length;
    assert.match(texto(t.panel()), /tres\x1b\[0m\x1b\[42m\./);
    m.lineas.length = 1;
    assert.equal(t.panel()!.render(40).length, alto);
});

test("el ratón llega a la línea del menú, sin llevarse el foco", () => {
    const t = preparar();
    t.iniciar();
    const m = menu(["────", "Menú", "", "", "  uno"]);
    t.poner(m);
    const y = t.panel()!.render(40).findIndex((linea) => linea.includes("uno"));
    const evento = { type: "press", button: "left", x: 5, y, screenX: 5, screenY: y, width: 40 } as TuiMouseEvent;
    const resultado = t.panel()!.handleMouse!(evento);
    assert.deepEqual(m.recibidos, [4]);
    assert.ok(resultado?.handled);
    assert.ok(!resultado.focus);
});

test("el borde es fino y siempre del color del editor, atenuado", () => {
    const t = preparar();
    t.iniciar();
    t.poner(menu(["Menú"]));
    assert.match(texto(t.panel()), /^ \x1b\[2m\x1b\[34m▁+\x1b\[39m\x1b\[22m /);
    assert.match(texto(t.panel()), / \x1b\[2m\x1b\[34m▔+\x1b\[39m\x1b\[22m /);
    // Pi lo cambia con el nivel de pensamiento; el gris ya es suave.
    t.editor.borderColor = (s) => `\x1b[90m${s}\x1b[39m`;
    assert.match(texto(t.panel()), /^ \x1b\[90m▁/);
    t.eventos.get("session_shutdown")!();
    assert.equal(t.editor.borderColor("x"), "\x1b[90mx\x1b[39m");
});

test("al acabar la sesión lo deja como estaba, y /reload lo vuelve a poner", () => {
    const t = preparar();
    t.iniciar();
    t.poner(menu(["Reloading"]));
    t.eventos.get("session_shutdown")!();
    assert.equal(t.panel(), undefined);
    assert.equal(texto(t.contenedor), "Reloading");
    t.iniciar();
    t.poner(t.editor);
    t.poner(menu(["otro"]));
    assert.match(texto(t.panel()), /otro/);
});

test("no hace nada fuera de la TUI", () => {
    const t = preparar();
    t.iniciar("print");
    t.poner(menu(["Menú"]));
    assert.equal(texto(t.contenedor), "Menú");
});
