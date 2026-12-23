import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_ZONAS } from "../../src/comun/zonas.ts";
import { guia } from "../../src/extensiones/guia/index.ts";

const ENTER = "\r";
const ESCAPE = "\u001b";

function abrir({ mode = "tui", filas = 34, columnas = 110, mensajes = false } = {}) {
    const manejadores = new Map<string, Function>();
    const oyentes: Function[] = [];
    const comandos = new Map<string, any>();
    const avisos: string[] = [];
    // Un overlay oculto (el globo mientras la mascota viaja) sigue abierto.
    const overlays: { abierto: () => boolean; render: () => string[]; opciones: any }[] = [];
    let controlador: any;
    let resultado: Promise<unknown> | undefined;

    guia({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        events: {
            on: (evento: string, funcion: Function) =>
                evento === EVENTO_ZONAS && oyentes.push(funcion),
        },
        registerCommand: (nombre: string, opciones: unknown) => comandos.set(nombre, opciones),
    } as unknown as ExtensionAPI);

    const tui = {
        terminal: { rows: filas, columns: columnas },
        requestRender() {},
        showOverlay(componente: any, opciones: any) {
            let quitado = false;
            overlays.push({
                abierto: () => !quitado,
                render: () => componente.render(opciones.width),
                opciones,
            });
            return {
                hide: () => (quitado = true),
                setHidden() {},
            };
        },
    };
    const ctx = {
        mode,
        sessionManager: {
            getEntries: () => (mensajes ? [{ type: "message" }] : []),
        },
        ui: {
            theme: { fg: (_color: string, texto: string) => texto },
            notify: (texto: string) => avisos.push(texto),
            custom: (crear: Function) =>
                (resultado = new Promise((terminar) => {
                    controlador = crear(tui, {}, {}, terminar);
                })),
        },
    };

    return {
        iniciar: (reason = "startup") => manejadores.get("session_start")?.({ reason }, ctx),
        cerrarSesion: () => manejadores.get("session_shutdown")?.({}, ctx),
        zonas: (origen: string, zonas: unknown[]) =>
            oyentes.forEach((oyente) => oyente({ origen, zonas })),
        tecla: (datos: string) => controlador.handleInput(datos),
        comando: (nombre: string) => comandos.get(nombre).handler("", ctx),
        abiertos: () => overlays.filter((o) => o.abierto()),
        texto: () => overlays.filter((o) => o.abierto()).flatMap((o) => o.render()).join("\n"),
        resultado: () => resultado,
        avisos,
    };
}

const BARRA = [
    { id: "qode", fila: 0, col: 1, ancho: 4, alto: 1 },
    { id: "carpeta", fila: 0, col: 8, ancho: 10, alto: 1 },
    { id: "modelo", fila: 0, col: 21, ancho: 7, alto: 1 },
];
const INICIO = [
    { id: "mascota", fila: 10, col: 29, ancho: 14, alto: 7 },
    { id: "atajo:commands", fila: 19, col: 32, ancho: 10, alto: 1 },
    { id: "editor", fila: 30, col: 0, ancho: 110, alto: 3, borde: "dentro" },
];

test("al arrancar presenta qode y recorre las zonas que hay, enmarcándolas", async () => {
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    assert.match(guiaAbierta.texto(), /I'm qode's pet/);
    assert.match(guiaAbierta.texto(), /1\/7/);

    guiaAbierta.tecla(ENTER);
    // El marco de «qode» en la fila 0: los lados y el fondo del bolsillo.
    assert.match(guiaAbierta.texto(), /╰────╯/);
    // Sin rama ni archivo cambiado, después de «qode» viene la carpeta.
    guiaAbierta.tecla(ENTER);
    assert.match(guiaAbierta.texto(), /The folder qode works in/);
    guiaAbierta.tecla("\u001b[D");
    assert.match(guiaAbierta.texto(), /This is the top bar/);

    for (let i = 0; i < 6; i++) {
        guiaAbierta.tecla(ENTER);
    }
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
});

test("Esc lo termina y quita todo lo que dibujó", async () => {
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.tecla(ENTER);
    assert.ok(guiaAbierta.abiertos().length > 2);
    guiaAbierta.tecla(ESCAPE);
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
});

test("solo arranca solo al abrir qode en la interfaz", () => {
    for (const [modo, razon] of [["tui", "new"], ["tui", "resume"], ["rpc", "startup"], ["print", "startup"]]) {
        const guiaAbierta = abrir({ mode: modo });
        guiaAbierta.iniciar(razon);
        assert.equal(guiaAbierta.resultado(), undefined, `${modo} ${razon}`);
    }
});

test("/tour lo repite; con conversación no señala lo que ya se desplazó", async () => {
    const guiaAbierta = abrir({ mensajes: true });
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    const fin = guiaAbierta.comando("tour");
    // Sin la mascota del inicio, la presentación va al centro.
    assert.match(guiaAbierta.texto(), /1\/6/);
    guiaAbierta.tecla(ESCAPE);
    await fin;
    assert.deepEqual(guiaAbierta.avisos, []);
});

test("/tour avisa si la terminal es demasiado pequeña", async () => {
    const guiaAbierta = abrir({ filas: 10, columnas: 40 });
    await guiaAbierta.comando("tour");
    assert.match(guiaAbierta.avisos[0] ?? "", /at least 60×20/);
});

test("al cerrar la sesión quita el recorrido", async () => {
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.cerrarSesion();
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
});
