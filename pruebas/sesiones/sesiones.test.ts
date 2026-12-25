import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { primerMensajeDe, tituloDeSesion } from "../../src/comun/sesion.ts";
import { sesiones } from "../../src/extensiones/sesiones/index.ts";
import { antiguedad, resumir } from "../../src/extensiones/sesiones/sesiones.ts";
import type { Sesion } from "../../src/extensiones/sesiones/sesiones.ts";
import { Vista } from "../../src/extensiones/sesiones/vista.ts";
import type { Eleccion } from "../../src/extensiones/sesiones/vista.ts";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";

afterEach(() => ponerIdioma("en"));

const ENTER = "\r";
const ESC = "\x1b";
const TAB = "\t";
const ABAJO = "\x1b[B";
const ALT_R = "\x1br";
const BORRAR_TODO = "\x15";

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => texto,
    bold: (texto: string) => texto,
} as any;

const info = (id: string, firstMessage: string, messageCount = 2, name?: string) =>
    ({ id, firstMessage, messageCount, name, modified: new Date(0), path: `/${id}` }) as any;
const ACTUAL = { id: "yo", ruta: "/yo", primerMensaje: "la mía" };

function preparar(sesiones: Sesion[], guarda = true) {
    const elegidas: Eleccion[] = [];
    const nombres: [string, string][] = [];
    let cerrada = false;
    const vista = new Vista({
        sesiones,
        ahora: 0,
        alElegir: (eleccion) => elegidas.push(eleccion),
        renombrar: ({ id }, nombre) => {
            nombres.push([id, nombre]);
            return guarda;
        },
        theme,
        filasTerminal: () => 30,
        borde: (texto) => texto,
        cerrar: () => (cerrada = true),
    });
    vista.focused = true;
    return {
        elegidas,
        nombres,
        cerrada: () => cerrada,
        pulsar: (...teclas: string[]) => teclas.forEach((tecla) => vista.handleInput(tecla)),
        ver: (ancho = 78) => {
            const lineas = vista.render(ancho);
            for (const linea of lineas) {
                assert.equal(visibleWidth(linea), ancho, JSON.stringify(linea));
            }
            return lineas.map(stripTerminalSequences).join("\n");
        },
    };
}

test("dice hace cuánto fue", () => {
    const hace = (minutos: number) => antiguedad(0, minutos * 60_000);
    assert.deepEqual(
        [0, 5, 59, 60, 1439, 1440, 13 * 1440, 14 * 1440].map(hace),
        ["now", "5m", "59m", "1h", "23h", "1d", "13d", "2w"],
    );
    // Un reloj que se atrasó no da tiempos negativos.
    assert.equal(hace(-5), "now");
});

test("el título es el nombre o, si no, el primer mensaje con texto", () => {
    assert.equal(tituloDeSesion("Con nombre", "hola"), "Con nombre");
    assert.equal(tituloDeSesion(undefined, "\n hola\n\nmundo"), "hola mundo");
    assert.equal(tituloDeSesion(undefined, "x".repeat(9999)).length, 200);
    const mensaje = (role: string, content: unknown) => ({ type: "message", message: { role, content } }) as any;
    const imagen = [{ type: "image" }];
    const texto = [{ type: "text", text: "mira" }];
    assert.equal(
        primerMensajeDe([mensaje("assistant", texto), mensaje("user", imagen), mensaje("user", texto), mensaje("user", "z")]),
        "mira",
    );
    assert.equal(primerMensajeDe([]), undefined);
});

test("la actual va primero, aunque no esté guardada, y las vacías no salen", () => {
    const guardadas = [info("a", "hola"), info("b", "x", 2, "Con nombre"), info("c", "", 0)];
    assert.deepEqual(
        resumir(guardadas, ACTUAL, 7).map(({ id, actual, modificada }) => [id, actual, modificada]),
        [["yo", true, 7], ["a", false, 0], ["b", false, 0]],
    );
    const conLaSuya = resumir([...guardadas, info("yo", "la mía")], ACTUAL, 7);
    assert.deepEqual(conLaSuya.map(({ id }) => id), ["yo", "a", "b"]);
    assert.equal(conLaSuya[0]!.modificada, 0);
});

test("lista las sesiones y abre la elegida, una nueva o todas", () => {
    const v = preparar(resumir([info("a", "hola"), info("b", "\x1b[2Jx")], ACTUAL, 0));
    assert.match(v.ver(), /Current[^]*la mía +now[^]*Earlier in this project[^]*hola[^]*More[^]*New session[^]*See all +\/resume/);
    assert.ok(!v.ver().includes("\x1b[2J"));
    v.pulsar(ABAJO, ENTER, ABAJO, ABAJO, ENTER, ABAJO, ENTER);
    assert.deepEqual(
        v.elegidas.map((una) => (una.tipo === "sesion" ? una.sesion.id : una.tipo)),
        ["a", "nueva", "todas"],
    );
    v.pulsar(ALT_R);
    assert.equal(v.cerrada(), true);
});

test("Tab cambia el nombre de la elegida y vuelve a ella", () => {
    const v = preparar(resumir([info("a", "hola"), info("b", "adiós", 2, "Vieja")], ACTUAL, 0));
    v.pulsar(ABAJO, TAB);
    assert.match(v.ver(), /Rename session/);
    v.pulsar(..."Mi título", ENTER);
    assert.deepEqual(v.nombres, [["a", "Mi título"]]);
    assert.match(v.ver(), /Mi título[^]*2\/5/);
    // Otra vez: empieza con el nombre nuevo, y sin cambios no guarda nada.
    v.pulsar(TAB, ENTER);
    assert.equal(v.nombres.length, 1);
    // Vacío lo quita, y Esc no guarda.
    v.pulsar(ABAJO, TAB, "z", ESC);
    assert.match(v.ver(), /Vieja/);
    v.pulsar(TAB, BORRAR_TODO, ENTER);
    assert.deepEqual(v.nombres.at(-1), ["b", ""]);
    assert.match(v.ver(), /adiós/);
    assert.equal(v.cerrada(), false);
});

test("renombrar conserva lo buscado, y lo que no es una sesión no se renombra", () => {
    const v = preparar(resumir([info("a", "hola"), info("b", "adiós")], ACTUAL, 0));
    v.pulsar(..."adi", TAB, ..."adivina", ENTER);
    assert.deepEqual(v.nombres, [["b", "adivina"]]);
    assert.match(v.ver(), /adivina[^]*1\/1/);
    const otra = preparar(resumir([], ACTUAL, 0));
    otra.pulsar(ABAJO, TAB);
    assert.match(otra.ver(), /New session/);
});

test("si no se pudo guardar, el nombre escrito sigue ahí", () => {
    const v = preparar(resumir([], ACTUAL, 0), false);
    v.pulsar(TAB, ..."Nombre", ENTER);
    assert.match(v.ver(), /Rename session[^]*Nombre/);
});

test("nada se sale, en los dos idiomas y a cualquier ancho", () => {
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        const v = preparar(resumir([info("a", "日x".repeat(60))], { ...ACTUAL, primerMensaje: "日".repeat(99) }, 0));
        [20, 40, 78].forEach(v.ver);
        v.pulsar(TAB);
        [20, 40, 78].forEach(v.ver);
    }
});

test("antes de cambiar de sesión pregunta solo si el agente trabaja, y al negarse sigue", async () => {
    let antes: any;
    sesiones({
        on: (evento: string, f: unknown) => evento === "session_before_switch" && (antes = f),
        events: { on() {} },
        registerCommand() {},
    } as any);
    const cambiar = async (libre: boolean, respuesta: boolean, mode = "tui") => {
        let preguntas = 0;
        let trabajando = 0;
        const resultado = await antes({ reason: "new" }, {
            mode,
            isIdle: () => libre,
            ui: { select: async (_t: string, [si, no]: string[]) => (preguntas++, respuesta ? si : no), setWorkingVisible: () => trabajando++ },
        });
        return [resultado?.cancel === true, preguntas, trabajando];
    };
    assert.deepEqual(await cambiar(true, false), [false, 0, 0]);
    assert.deepEqual(await cambiar(false, true), [false, 1, 0]);
    assert.deepEqual(await cambiar(false, false), [true, 1, 1]);
    assert.deepEqual(await cambiar(false, false, "print"), [false, 0, 0]);
});
