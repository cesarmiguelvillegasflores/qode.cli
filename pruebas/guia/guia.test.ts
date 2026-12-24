import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_TARJETA, EVENTO_ZONAS } from "../../src/comun/zonas.ts";
import { guia } from "../../src/extensiones/guia/index.ts";

const ENTER = "\r";
const ESCAPE = "\u001b";

function abrir({ mode = "tui", filas = 34, columnas = 110, mensajes = false } = {}) {
    const manejadores = new Map<string, Function>();
    const oyentes: Function[] = [];
    const comandos = new Map<string, any>();
    const avisos: string[] = [];
    // Lo que la guía dice al inicio sobre la tarjeta, en orden.
    const tarjeta: string[] = [];
    // Un overlay oculto (el globo mientras la mascota viaja) sigue abierto.
    const overlays: { abierto: () => boolean; render: () => string[]; opciones: any }[] = [];
    let controlador: any;
    let resultado: Promise<unknown> | undefined;

    guia({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        events: {
            on: (evento: string, funcion: Function) =>
                evento === EVENTO_ZONAS && oyentes.push(funcion),
            emit: (evento: string, datos: any) =>
                evento === EVENTO_TARJETA && tarjeta.push(datos.estado),
        },
        registerCommand: (nombre: string, opciones: unknown) => comandos.set(nombre, opciones),
    } as unknown as ExtensionAPI);

    const tui = {
        terminal: { rows: filas, columns: columnas },
        viewportTop: 0,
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
        tarjeta,
        desplazar: (lineas: number) => (tui.viewportTop = lineas),
    };
}

const BARRA = [
    { id: "qode", fila: 0, col: 1, ancho: 4, alto: 1 },
    { id: "carpeta", fila: 0, col: 8, ancho: 10, alto: 1 },
    { id: "modelo", fila: 0, col: 21, ancho: 7, alto: 1 },
];
const INICIO = [
    { id: "mascota", fila: 10, col: 29, ancho: 14, alto: 7 },
    { id: "logo", fila: 10, col: 26, ancho: 58, alto: 8 },
    { id: "atajo:commands", fila: 19, col: 32, ancho: 10, alto: 1 },
    { id: "editor", fila: 30, col: 0, ancho: 110, alto: 3, borde: "dentro" },
];

// Relojes simulados: la mascota tarda en viajar de un sitio a otro.
function conReloj(t: TestContext) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    return (ms = 1000) => t.mock.timers.tick(ms);
}

test("sale del inicio, recorre las zonas que hay enmarcándolas y vuelve", async (t) => {
    const esperar = conReloj(t);
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    // La mascota aparece sobre la del inicio, que deja su hueco.
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota"]);
    esperar();
    // Al llegar, «qode.cli» queda solo y centrado.
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota", "solo-logo"]);
    assert.match(guiaAbierta.texto(), /I'm null, qode\.cli's pet/);
    assert.match(guiaAbierta.texto(), /1\/7/);
    // El logo se señala sin marco: solo están la mascota y el globo.
    assert.equal(guiaAbierta.abiertos().length, 2);

    guiaAbierta.tecla(ENTER);
    // El marco de «qode» en la fila 0: los lados y el fondo del bolsillo.
    assert.match(guiaAbierta.texto(), /╰────╯/);
    // Sin rama ni archivo cambiado, después de «qode» viene la carpeta.
    guiaAbierta.tecla(ENTER);
    assert.match(guiaAbierta.texto(), /The folder qode\.cli works in/);
    guiaAbierta.tecla("\u001b[D");
    assert.match(guiaAbierta.texto(), /This is the top bar/);

    for (let i = 0; i < 6; i++) {
        guiaAbierta.tecla(ENTER);
    }
    // Vuelve: el logo regresa a su sitio y deja el hueco a la mascota.
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota", "solo-logo", "sin-mascota"]);
    // Mientras vuelve, las teclas no hacen nada.
    guiaAbierta.tecla(ESCAPE);
    guiaAbierta.tecla("\u001b[D");
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota", "solo-logo", "sin-mascota"]);
    esperar();
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota", "solo-logo", "sin-mascota", "completa"]);
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
});

test("Esc también la lleva de vuelta y quita todo lo que dibujó", async (t) => {
    const esperar = conReloj(t);
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    esperar();
    guiaAbierta.tecla(ENTER);
    assert.ok(guiaAbierta.abiertos().length > 2);
    guiaAbierta.tecla(ESCAPE);
    esperar();
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
    assert.equal(guiaAbierta.tarjeta.at(-1), "completa");
});

test("sin el dibujo del inicio no toca la tarjeta y Esc cierra en el acto", async () => {
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", []);
    guiaAbierta.tecla(ENTER);
    assert.ok(guiaAbierta.abiertos().length > 2);
    guiaAbierta.tecla(ESCAPE);
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
    assert.deepEqual(guiaAbierta.tarjeta, []);
});

test("solo arranca solo al abrir qode en la interfaz", () => {
    for (const [modo, razon] of [["tui", "new"], ["tui", "resume"], ["rpc", "startup"], ["print", "startup"]]) {
        const guiaAbierta = abrir({ mode: modo });
        guiaAbierta.iniciar(razon);
        assert.equal(guiaAbierta.resultado(), undefined, `${modo} ${razon}`);
    }
});

test("/tour lo repite; con conversación solo usa de la tarjeta la mascota", async () => {
    const guiaAbierta = abrir({ mensajes: true });
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    const fin = guiaAbierta.comando("tour");
    // No señala los atajos de la tarjeta, pero si se ve su dibujo null sale
    // de él: la tarjeta no puede seguir mostrándolo con null fuera.
    assert.match(guiaAbierta.texto(), /1\/6/);
    assert.equal(guiaAbierta.tarjeta[0], "sin-mascota");
    guiaAbierta.tecla(ESCAPE);
    await fin;
    assert.deepEqual(guiaAbierta.avisos, []);
    assert.equal(guiaAbierta.tarjeta.at(-1), "completa");
});

test("con la tarjeta desplazada fuera de la pantalla, null no sale de ella", async () => {
    const guiaAbierta = abrir({ mensajes: true });
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    guiaAbierta.desplazar(20);
    const fin = guiaAbierta.comando("tour");
    assert.match(guiaAbierta.texto(), /1\/6/);
    guiaAbierta.tecla(ESCAPE);
    await fin;
    assert.deepEqual(guiaAbierta.tarjeta, []);
});

test("si Pi desplaza la cabecera, los marcos la siguen y se salta lo que no se ve", (t) => {
    const esperar = conReloj(t);
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("inicio", INICIO);
    esperar();
    guiaAbierta.tecla(ENTER);
    // El marco más alto: su línea de arriba va una fila sobre los atajos.
    const arriba = () =>
        guiaAbierta.abiertos().find((o) => o.render()[0]?.startsWith("╭──────────╮"))?.opciones.row;
    esperar();
    assert.equal(arriba(), 18);
    // Los avisos llegan con la guía abierta.
    guiaAbierta.desplazar(8);
    esperar();
    assert.equal(arriba(), 10);

    // Con los atajos fuera de la pantalla solo quedan los pasos fijos y el chat.
    guiaAbierta.desplazar(25);
    guiaAbierta.tecla("\u001b[D");
    esperar();
    assert.match(guiaAbierta.texto(), /1\/3/);
});

test("/tour avisa si la terminal es demasiado pequeña", async () => {
    const guiaAbierta = abrir({ filas: 10, columnas: 40 });
    await guiaAbierta.comando("tour");
    assert.match(guiaAbierta.avisos[0] ?? "", /at least 60×20/);
});

test("al cerrar la sesión quita el recorrido sin esperar y repone la tarjeta", async () => {
    const guiaAbierta = abrir();
    guiaAbierta.iniciar();
    guiaAbierta.zonas("barra", BARRA);
    guiaAbierta.zonas("inicio", INICIO);
    guiaAbierta.cerrarSesion();
    assert.equal(await guiaAbierta.resultado(), true);
    assert.equal(guiaAbierta.abiertos().length, 0);
    assert.deepEqual(guiaAbierta.tarjeta, ["sin-mascota", "completa"]);
});
