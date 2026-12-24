import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS } from "../../src/comun/zonas.ts";
import { bienvenida } from "../../src/extensiones/bienvenida/index.ts";

const ENTER = "\r";
const ESCAPE = "\u001b";

// La bienvenida apunta en qode.json que ya se vio: nunca en el del usuario.
const carpeta = mkdtempSync(join(tmpdir(), "qode-bienvenida-"));
const ajustes = join(carpeta, "qode.json");
process.env["PI_CODING_AGENT_DIR"] = carpeta;
beforeEach(() => rmSync(ajustes, { force: true }));
after(() => rmSync(carpeta, { recursive: true }));

function abrir({ mode = "tui", filas = 34, columnas = 110, mensajes = false, modelo = true } = {}) {
    const manejadores = new Map<string, Function>();
    const oyentes = new Map<string, Function>();
    const comandos = new Map<string, any>();
    const avisos: string[] = [];
    // Dónde dice la bienvenida que está null, en orden.
    const lugares: string[] = [];
    // Un overlay oculto (el globo mientras la mascota viaja) sigue abierto.
    const overlays: { abierto: () => boolean; render: () => string[]; opciones: any }[] = [];
    let controlador: any;
    let resultado: Promise<unknown> | undefined;

    bienvenida({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        events: {
            on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
            emit: (evento: string, datos: any) =>
                evento === EVENTO_NULL && lugares.push(datos.lugar),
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
        model: modelo ? MODELO : SIN_MODELO,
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
        // Abre la sesión y el usuario entra desde la portada.
        iniciar: (conEnter = true) => {
            manejadores.get("session_start")?.({}, ctx);
            oyentes.get(EVENTO_CHAT)!({ estado: "abriendo" });
            assert.equal(resultado, undefined);
            oyentes.get(EVENTO_CHAT)!({ estado: "abierto", conEnter });
        },
        cerrarSesion: () => manejadores.get("session_shutdown")?.({}, ctx),
        zonas: (origen: string, zonas: unknown[]) =>
            oyentes.get(EVENTO_ZONAS)!({ origen, zonas }),
        tecla: (datos: string) => controlador.handleInput(datos),
        comando: (nombre: string) => comandos.get(nombre).handler("", ctx),
        abiertos: () => overlays.filter((o) => o.abierto()),
        texto: () => overlays.filter((o) => o.abierto()).flatMap((o) => o.render()).join("\n"),
        resultado: () => resultado,
        avisos,
        lugares,
        desplazar: (lineas: number) => (tui.viewportTop = lineas),
    };
}

const MODELO = { id: "modelo-a", provider: "a", api: "a" };
// El de relleno que pone Pi sin sesión iniciada.
const SIN_MODELO = { id: "unknown", provider: "unknown", api: "unknown" };

const BARRA = [
    { id: "qode", fila: 0, col: 1, ancho: 4, alto: 1 },
    { id: "carpeta", fila: 0, col: 8, ancho: 10, alto: 1 },
    { id: "modelo", fila: 0, col: 21, ancho: 7, alto: 1 },
];
const INICIO = [
    { id: "logo", fila: 10, col: 26, ancho: 58, alto: 8 },
    { id: "atajo:commands", fila: 19, col: 32, ancho: 10, alto: 1 },
];
const CHAT = [
    { id: "editor", fila: 30, col: 10, ancho: 100, alto: 3, borde: "dentro" },
    { id: "null", fila: 30, col: 1, ancho: 7, alto: 4 },
];

// Relojes simulados: la mascota tarda en viajar de un sitio a otro.
function conReloj(t: TestContext) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    return (ms = 1000) => t.mock.timers.tick(ms);
}

test("sale de su sitio, recorre las zonas que hay enmarcándolas y vuelve", async (t) => {
    const esperar = conReloj(t);
    const abierta = abrir();
    abierta.zonas("barra", BARRA);
    abierta.zonas("inicio", INICIO);
    abierta.zonas("chat", CHAT);
    abierta.iniciar();
    assert.deepEqual(abierta.lugares, ["saliendo"]);
    esperar();
    assert.deepEqual(abierta.lugares, ["saliendo", "fuera"]);
    assert.match(abierta.texto(), /I'm null, qode\.cli's pet/);
    assert.match(abierta.texto(), /1\/7/);
    // El logo se señala sin marco: solo están la mascota y el globo.
    assert.equal(abierta.abiertos().length, 2);

    abierta.tecla(ENTER);
    // El marco de «qode» en la fila 0: los lados y el fondo del bolsillo.
    assert.match(abierta.texto(), /╰────╯/);
    // Sin rama ni archivo cambiado, después de «qode» viene la carpeta.
    abierta.tecla(ENTER);
    assert.match(abierta.texto(), /The folder qode\.cli works in/);
    abierta.tecla("\u001b[D");
    assert.match(abierta.texto(), /This is the top bar/);

    for (let i = 0; i < 6; i++) {
        abierta.tecla(ENTER);
    }
    assert.deepEqual(abierta.lugares, ["saliendo", "fuera", "volviendo"]);
    // Mientras vuelve, las teclas no hacen nada.
    abierta.tecla(ESCAPE);
    abierta.tecla("\u001b[D");
    assert.deepEqual(abierta.lugares, ["saliendo", "fuera", "volviendo"]);
    esperar();
    assert.deepEqual(abierta.lugares, ["saliendo", "fuera", "volviendo", "en-casa"]);
    assert.equal(await abierta.resultado(), true);
    assert.equal(abierta.abiertos().length, 0);
});

test("Esc también la lleva de vuelta y quita todo lo que dibujó", async (t) => {
    const esperar = conReloj(t);
    const abierta = abrir();
    abierta.zonas("barra", BARRA);
    abierta.zonas("inicio", INICIO);
    abierta.zonas("chat", CHAT);
    abierta.iniciar();
    esperar();
    abierta.tecla(ENTER);
    assert.ok(abierta.abiertos().length > 2);
    abierta.tecla(ESCAPE);
    esperar();
    assert.equal(await abierta.resultado(), true);
    assert.equal(abierta.abiertos().length, 0);
    assert.equal(abierta.lugares.at(-1), "en-casa");
});

test("sin sitio junto al chat, Esc cierra en el acto", async () => {
    const abierta = abrir();
    abierta.zonas("barra", BARRA);
    abierta.zonas("inicio", []);
    abierta.iniciar();
    abierta.tecla(ENTER);
    assert.ok(abierta.abiertos().length > 2);
    abierta.tecla(ESCAPE);
    assert.equal(await abierta.resultado(), true);
    assert.equal(abierta.abiertos().length, 0);
    assert.deepEqual(abierta.lugares, ["fuera", "en-casa"]);
});

test("solo arranca solo la primera vez, y si se entró con Enter", async () => {
    const sinEnter = abrir();
    sinEnter.iniciar(false);
    assert.equal(sinEnter.resultado(), undefined);

    const primera = abrir();
    primera.iniciar();
    primera.tecla(ESCAPE);
    await primera.resultado();
    assert.deepEqual(JSON.parse(readFileSync(ajustes, "utf8")), { tourSeen: true });

    const segunda = abrir();
    segunda.iniciar();
    assert.equal(segunda.resultado(), undefined);
});

test("si qode se cierra a mitad de la bienvenida, no cuenta como vista", async () => {
    const abierta = abrir();
    abierta.iniciar();
    abierta.cerrarSesion();
    await abierta.resultado();
    assert.throws(() => readFileSync(ajustes));
});

test("con un qode.json dañado se puede ver la bienvenida y no lo toca", async () => {
    writeFileSync(ajustes, "{roto");
    const abierta = abrir();
    abierta.iniciar();
    abierta.tecla(ESCAPE);
    assert.equal(await abierta.resultado(), true);
    assert.equal(readFileSync(ajustes, "utf8"), "{roto");
});

test("/welcome lo repite; con conversación no usa la tarjeta del inicio", async (t) => {
    const esperar = conReloj(t);
    const abierta = abrir({ mensajes: true });
    abierta.zonas("barra", BARRA);
    abierta.zonas("inicio", INICIO);
    abierta.zonas("chat", CHAT);
    const fin = abierta.comando("welcome");
    assert.match(abierta.texto(), /1\/7/);
    abierta.tecla(ESCAPE);
    esperar();
    await fin;
    assert.deepEqual(abierta.avisos, []);
    assert.equal(abierta.lugares.at(-1), "en-casa");
});

test("si Pi desplaza la cabecera, los marcos la siguen y se salta lo que no se ve", (t) => {
    const esperar = conReloj(t);
    const abierta = abrir();
    abierta.zonas("inicio", INICIO);
    abierta.zonas("chat", CHAT);
    abierta.iniciar();
    esperar();
    abierta.tecla(ENTER);
    // El marco más alto: su línea de arriba va una fila sobre los atajos.
    const arriba = () =>
        abierta.abiertos().find((o) => o.render()[0]?.startsWith("╭──────────╮"))?.opciones.row;
    esperar();
    assert.equal(arriba(), 18);
    // Los avisos llegan con la bienvenida abierta.
    abierta.desplazar(8);
    esperar();
    assert.equal(arriba(), 10);

    // Con los atajos fuera de la pantalla solo quedan los pasos fijos, el chat y
    // el que cuenta los atajos desde él.
    abierta.desplazar(25);
    abierta.tecla("\u001b[D");
    esperar();
    assert.match(abierta.texto(), /1\/4/);
});

test("/welcome avisa si la terminal es demasiado pequeña", async () => {
    const abierta = abrir({ filas: 10, columnas: 40 });
    await abierta.comando("welcome");
    assert.match(abierta.avisos[0] ?? "", /at least 60×20/);
});

test("al cerrar la sesión quita la bienvenida sin esperar y null queda en su sitio", async () => {
    const abierta = abrir();
    abierta.zonas("barra", BARRA);
    abierta.zonas("inicio", INICIO);
    abierta.zonas("chat", CHAT);
    abierta.iniciar();
    abierta.cerrarSesion();
    assert.equal(await abierta.resultado(), true);
    assert.equal(abierta.abiertos().length, 0);
    assert.deepEqual(abierta.lugares, ["saliendo", "en-casa"]);
});

const CONSUMO = [
    { id: "contexto", fila: 0, col: 60, ancho: 15, alto: 1 },
    { id: "costo", fila: 0, col: 78, ancho: 6, alto: 1 },
    { id: "velocidad", fila: 0, col: 87, ancho: 7, alto: 1 },
];
const USO = { id: "uso", fila: 0, col: 97, ancho: 20, alto: 1 };

test("explica el contexto, el costo, la velocidad y el uso, aunque el uso llegue a mitad", () => {
    const abierta = abrir();
    abierta.zonas("barra", [...BARRA, ...CONSUMO]);
    abierta.iniciar();
    const siguiente = (texto: RegExp) => {
        abierta.tecla(ENTER);
        assert.match(abierta.texto(), texto);
    };
    siguiente(/top bar/);
    siguiente(/The folder/);
    siguiente(/The AI model/);
    siguiente(/The context:/);
    siguiente(/What this conversation costs/);
    siguiente(/tokens .* per second/s);
    siguiente(/if your provider reports it/);
    const cuenta = () => abierta.texto().match(/\d+\/\d+/)![0];
    assert.equal(cuenta(), "8/9");
    // El proveedor responde: pasa a explicarlo, sin perder la cuenta.
    abierta.zonas("barra", [...BARRA, ...CONSUMO, USO]);
    assert.match(abierta.texto(), /What you've used/);
    assert.equal(cuenta(), "8/9");
    siguiente(/type \/welcome/);
});

test("sin modelo dice cómo conectar uno y qué se verá entonces", () => {
    const abierta = abrir({ modelo: false });
    abierta.zonas("barra", BARRA);
    abierta.iniciar();
    for (let i = 0; i < 3; i++) {
        abierta.tecla(ENTER);
    }
    assert.match(abierta.texto(), /\/login/);
    assert.match(abierta.texto(), /4\/5/);
});
