import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Text, setKeybindings } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { EVENTO_ACTIVIDAD } from "../../src/comun/actividad.ts";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS } from "../../src/comun/zonas.ts";
import { ESTADO_MODO } from "../../src/comun/modo.ts";
import { chat } from "../../src/extensiones/chat/index.ts";
import { paneles } from "../../src/extensiones/paneles/index.ts";

// Pi no lo exporta.
const { KeybindingsManager: TeclasDePi } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

setKeybindings(new TeclasDePi());
// Que la miniatura no dependa de la terminal donde se ejecutan.
for (const variable of ["KITTY_WINDOW_ID", "KITTY_PID", "GHOSTTY_RESOURCES_DIR", "TERM"]) {
    delete process.env[variable];
}
const FILA_MINI = "⣿⡇⡢ ⠰⢸";

function preparar({ mensajes = false, escrito = "", conTarjeta = true, columnas = 100 } = {}) {
    const manejadores = new Map<string, Function[]>();
    const oyentes = new Map<string, Function[]>();
    const avisos: { evento: string; datos: any }[] = [];
    const agregar = (mapa: Map<string, Function[]>) => (nombre: string, f: Function) =>
        void mapa.set(nombre, [...(mapa.get(nombre) ?? []), f]);
    const emitir = (evento: string, datos: unknown) => {
        avisos.push({ evento, datos });
        oyentes.get(evento)?.forEach((f) => f(datos));
    };
    const pi = { on: agregar(manejadores), events: { on: agregar(oyentes), emit: emitir } } as unknown as ExtensionAPI;
    // Como en cli.ts: el chat dibuja por fuera de los paneles.
    paneles(pi);
    chat(pi);

    const clics: TuiMouseEvent[] = [];
    let texto = escrito;
    const editor = {
        actionHandlers: new Map(),
        onSubmit() {},
        getText: () => texto,
        render: (ancho: number) => ["─".repeat(ancho), "x".repeat(ancho), "─".repeat(ancho)],
        handleMouse: (evento: TuiMouseEvent) => void clics.push(evento),
        invalidate() {},
    };
    const contenedor = new Container();
    contenedor.addChild(editor as unknown as Component);
    const documento = new Container();
    documento.addChild(new Text("CABECERA", 0, 0));
    documento.addChild(new Text("AVISO DE PI", 0, 0));
    const pie = new Text("PIE", 0, 0);
    const estado = { foco: editor as unknown, libre: true };
    let overlays = 0;
    const tui = {
        children: [documento, contenedor, new Container(), pie],
        terminal: { rows: 40, columns: columnas },
        viewportTop: 0,
        requestRender() {},
        getFocusedComponent: () => estado.foco,
        showOverlay() {
            overlays++;
            return { hide: () => void overlays--, setHidden() {}, getBounds: () => undefined };
        },
    };
    const teclas: Function[] = [];
    const theme = {
        fg: (_c: string, t: string) => t,
        getThinkingBorderColor: () => (t: string) => t,
    };
    const ctx = {
        mode: "tui",
        isIdle: () => estado.libre,
        sessionManager: { getEntries: () => (mensajes ? [{ type: "message" }] : []) },
        ui: {
            theme,
            // Bajo el chat, el modo ocupa 6 columnas.
            setFooter: (f: Function) =>
                void f(tui, theme, { getExtensionStatuses: () => new Map([[ESTADO_MODO, "manual"]]) }),
            onTerminalInput: (f: Function) => void teclas.push(f),
            custom: (f: Function) => void f(tui, theme, {}, () => {}),
        },
    };
    const llamar = (nombre: string, datos: object = {}) => manejadores.get(nombre)?.forEach((f) => f(datos, ctx));
    if (conTarjeta) {
        emitir(EVENTO_ZONAS, { origen: "inicio", zonas: [{ id: "mascota", fila: 10, col: 20, ancho: 14, alto: 7 }] });
    }
    return {
        iniciar: (reason = "startup") => llamar("session_start", { reason }),
        llamar,
        emitir,
        tecla: (datos: string) => teclas.map((f) => f(datos)).find((r) => r),
        abajo: () => [contenedor, tui.children[2]!, pie].flatMap((c) => c.render(columnas)),
        arriba: () => documento.render(columnas).map((l) => l.trim()),
        estados: () => avisos.filter((a) => a.evento === EVENTO_CHAT).map((a) => a.datos),
        zonas: () => avisos.findLast((a) => a.evento === EVENTO_ZONAS)!.datos,
        overlays: () => overlays,
        contenedor,
        estado,
        clics,
        editor,
        terminal: tui.terminal,
    };
}

function conReloj(t: TestContext) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    return (ms = 1000) => t.mock.timers.tick(ms);
}

const hayMini = (lineas: string[]) => lineas.some((l) => l.includes(FILA_MINI));

test("la portada esconde el chat, el pie y los avisos de Pi, sin mover nada", () => {
    const p = preparar();
    p.iniciar();
    assert.deepEqual(p.estados().map((e) => e.estado), ["portada"]);
    assert.deepEqual(p.abajo(), ["", "", "", ""]);
    assert.deepEqual(p.arriba(), ["CABECERA"]);
    // Escondido, tampoco recibe el ratón.
    p.contenedor.handleMouse({ type: "click", x: 20, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    assert.equal(p.clics.length, 0);
});

test("Enter muestra el chat, null viaja y al llegar queda a su izquierda", (t) => {
    const esperar = conReloj(t);
    const p = preparar();
    p.iniciar();
    assert.deepEqual(p.tecla("\r"), { consume: true });
    assert.deepEqual(p.estados().at(-1), { estado: "abriendo", conEnter: false });
    assert.equal(p.overlays(), 1);
    assert.match(p.abajo()[0]!, /^ {10}╭─+╮$/);
    assert.ok(!hayMini(p.abajo()));
    assert.deepEqual(p.arriba(), ["CABECERA", "AVISO DE PI"]);
    esperar();
    assert.deepEqual(p.estados().at(-1), { estado: "abierto", conEnter: true });
    assert.equal(p.overlays(), 0);
    const lineas = p.abajo();
    assert.equal(lineas.length, 4);
    assert.match(lineas[1]!, new RegExp(`^  ${FILA_MINI}  │ x+ │$`));
    assert.match(lineas[3]!, /^   ⠈⠁ ⠉ {3}PIE/);
    // Ya no es la portada: Enter es del chat.
    assert.equal(p.tecla("\r"), undefined);
});

test("otra tecla abre el chat y sigue su camino; salir no lo abre", () => {
    const p = preparar({ conTarjeta: false });
    p.iniciar();
    assert.equal(p.tecla("\x04"), undefined);
    assert.equal(p.estados().at(-1).estado, "portada");
    // Con un diálogo abierto las teclas son suyas.
    p.estado.foco = {};
    assert.equal(p.tecla("\r"), undefined);
    assert.equal(p.estados().at(-1).estado, "portada");
    p.estado.foco = p.editor;
    assert.equal(p.tecla("h"), undefined);
    // Sin la tarjeta en pantalla no hay viaje.
    assert.deepEqual(p.estados().at(-1), { estado: "abierto", conEnter: false });
});

test("un mensaje enviado desde fuera también lo abre", () => {
    const p = preparar({ conTarjeta: false });
    p.iniciar();
    p.llamar("input");
    assert.equal(p.estados().at(-1).estado, "abierto");
});

test("sin portada si hay conversación, algo escrito o no es el arranque", () => {
    for (const [opciones, razon] of [[{ mensajes: true }, "startup"], [{ escrito: "a" }, "startup"], [{}, "new"], [{}, "reload"]] as const) {
        const p = preparar(opciones);
        p.iniciar(razon);
        assert.deepEqual(p.estados().map((e) => e.estado), ["abierto"]);
        assert.ok(hayMini(p.abajo()));
    }
});

test("mientras null está fuera, su sitio queda vacío y el chat no se mueve", () => {
    const p = preparar();
    p.iniciar("new");
    p.emitir(EVENTO_NULL, { lugar: "saliendo" });
    assert.ok(!hayMini(p.abajo()));
    assert.match(p.abajo()[0]!, /^ {10}╭/);
    p.emitir(EVENTO_NULL, { lugar: "en-casa" });
    assert.ok(hayMini(p.abajo()));
});

test("con un menú en un panel o una pregunta abajo, null sigue junto al chat", () => {
    const p = preparar();
    p.iniciar("new");
    const poner = (c: Component) => {
        p.contenedor.clear();
        p.contenedor.addChild(c);
    };
    poner(new Text("MENÚ", 0, 0));
    assert.match(p.abajo()[1]!, /│ x+ │$/);
    assert.ok(hayMini(p.abajo()));
    assert.ok(!p.abajo().join("").includes("MENÚ"));
    // Lo que no va en un panel, como un permiso, se dibuja en el sitio del chat.
    p.estado.libre = false;
    p.llamar("session_shutdown");
    p.iniciar("new");
    p.contenedor.clear();
    p.contenedor.children.push(new Text("¿Permitir?\nSí\nNo", 0, 0));
    assert.match(p.abajo()[1]!, new RegExp(`${FILA_MINI}  Sí`));
});

test("el ratón llega al editor en su columna", () => {
    const p = preparar();
    p.iniciar("new");
    p.abajo();
    p.contenedor.handleMouse({ type: "click", x: 15, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    // 10 de null, 1 del borde y 1 de aire.
    assert.equal(p.clics[0]?.x, 3);
    p.contenedor.handleMouse({ type: "click", x: 4, y: 1, width: 100, height: 3 } as TuiMouseEvent);
    assert.equal(p.clics.length, 1);
});

test("dice dónde están el chat y null", () => {
    const p = preparar();
    p.iniciar("new");
    p.abajo();
    assert.deepEqual(p.zonas(), {
        origen: "chat",
        zonas: [
            { id: "editor", fila: 36, col: 10, ancho: 90, alto: 3, borde: "dentro" },
            { id: "null", fila: 36, col: 1, ancho: 7, alto: 4 },
            { id: "modo", fila: 39, col: 10, ancho: 6, alto: 1 },
        ],
    });
});

test("en una terminal estrecha el chat ocupa todo el ancho, sin null", () => {
    const p = preparar({ columnas: 50 });
    p.iniciar("new");
    assert.match(p.abajo()[0]!, /^╭─{48}╮$/);
    assert.ok(!p.zonas().zonas.some((z: any) => z.id === "null"));
});

test("al cerrar la sesión deja todo como estaba", () => {
    const p = preparar();
    p.iniciar();
    p.llamar("session_shutdown");
    assert.deepEqual(p.abajo().map((l) => l.trim()), ["─".repeat(100), "x".repeat(100), "─".repeat(100), "PIE"]);
    assert.deepEqual(p.arriba(), ["CABECERA", "AVISO DE PI"]);
});

test("mientras el agente trabaja, null lo representa y el chat le hace sitio", (t) => {
    const esperar = conReloj(t);
    const p = preparar();
    p.iniciar("new");
    p.emitir(EVENTO_ACTIVIDAD, { actividad: "pensando" });
    const sangrias = Array.from({ length: 7 }, () => {
        const col = p.abajo()[0]!.indexOf("╭");
        esperar(25);
        return col;
    });
    // De columna en columna, sin saltos.
    assert.deepEqual(sangrias, [10, 11, 12, 13, 14, 15, 16]);
    const antes = p.abajo().join("\n");
    esperar(400);
    assert.notEqual(p.abajo().join("\n"), antes);
    assert.ok(p.abajo().every((linea) => linea.trimEnd().length <= 100));
    p.emitir(EVENTO_ACTIVIDAD, { actividad: undefined });
    esperar();
    assert.equal(p.abajo()[0]!.indexOf("╭"), 10);
    assert.ok(hayMini(p.abajo()));
});

test("null se queda quieto si el agente pregunta, y su objeto no sale si no cabe", (t) => {
    const esperar = conReloj(t);
    const p = preparar();
    p.iniciar("new");
    p.emitir(EVENTO_ACTIVIDAD, { actividad: "ejecutando" });
    esperar();
    assert.ok(!hayMini(p.abajo()));
    const pregunta = new Text("¿Permitir?\nSí\nNo", 0, 0);
    p.contenedor.children.splice(0, 1, pregunta);
    p.estado.foco = pregunta;
    esperar();
    assert.match(p.abajo()[1]!, new RegExp(`${FILA_MINI}  Sí`));

    const estrecho = preparar({ columnas: 60 });
    estrecho.iniciar("new");
    estrecho.emitir(EVENTO_ACTIVIDAD, { actividad: "ejecutando" });
    esperar();
    assert.equal(estrecho.abajo()[0]!.indexOf("╭"), 10);
    assert.ok(hayMini(estrecho.abajo()));
});

test("al cerrar la sesión a medio trabajo la animación termina", (t) => {
    const esperar = conReloj(t);
    const p = preparar();
    p.iniciar("new");
    p.emitir(EVENTO_ACTIVIDAD, { actividad: "conectando" });
    esperar();
    p.llamar("session_shutdown");
    p.iniciar("new");
    esperar();
    assert.equal(p.abajo()[0]!.indexOf("╭"), 10);
});
