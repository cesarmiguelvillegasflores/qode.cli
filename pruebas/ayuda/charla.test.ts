import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { PET } from "../../src/comun/pet.ts";
import { Charla } from "../../src/extensiones/ayuda/charla.ts";
import type { Eleccion } from "../../src/extensiones/ayuda/charla.ts";
import { opciones } from "../../src/extensiones/ayuda/temas.ts";
import { textos } from "../../src/extensiones/ayuda/textos.ts";

const ABAJO = "\x1b[B";
const ARRIBA = "\x1b[A";
const ENTER = "\r";
const ESC = "\x1b";

afterEach(() => ponerIdioma("en"));

const theme = {
    fg: (_c: string, t: string) => t,
    bg: (_c: string, t: string) => t,
    bold: (t: string) => t,
} as unknown as Theme;

function crear({ filas = 40, modelo = true } = {}) {
    const elegidas: Eleccion[] = [];
    let cerrada = false;
    const charla = new Charla({
        opciones: opciones(),
        theme,
        filasTerminal: () => filas,
        borde: (t) => t,
        pintarNull: (t) => t,
        hayModelo: () => modelo,
        // Como «agente»: las demás lecciones no lo necesitan.
        necesitaModelo: (tema) => tema === "agente",
        entorno: {},
        alElegir: (e) => void elegidas.push(e),
        cerrar: () => (cerrada = true),
    });
    const pulsar = (...teclas: string[]) => teclas.forEach((t) => charla.handleInput(t));
    const globo = () => plano(charla.textoDelGlobo());
    return { charla, elegidas, pulsar, globo, cerrada: () => cerrada };
}

const plano = (texto: string) => texto.replace(/\s+/g, " ");

test("ninguna línea pasa del ancho y null sale solo si cabe con la lista", () => {
    for (const filas of [12, 15, 24, 40, 60]) {
        const { charla } = crear({ filas });
        for (const ancho of [20, 40, 66, 120]) {
            const lineas = charla.render(ancho);
            assert.ok(lineas.length <= filas, `${filas}x${ancho}: ${lineas.length}`);
            for (const linea of lineas) {
                assert.equal(visibleWidth(linea), ancho, `${filas}x${ancho}`);
            }
        }
    }
    assert.ok(crear({ filas: 40 }).charla.render(66).some((l) => l.includes(PET[1]!)));
    assert.ok(!crear({ filas: 15 }).charla.render(66).some((l) => l.includes(PET[1]!)));
});

test("null saluda y luego resume el tema marcado", () => {
    const t = crear();
    assert.match(plano(t.charla.render(66).join(" ")), /Hi! I'm null/);
    assert.ok(t.globo().includes(plano(textos().saludo)));
    t.pulsar(ABAJO);
    assert.ok(t.globo().includes(plano(textos().temas.modelo.resumen)));
    t.pulsar(ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "modelo" }]);
});

test("en español, buscar y elegir un tema", () => {
    ponerIdioma("es");
    const t = crear();
    t.pulsar(..."mcp");
    assert.ok(t.globo().includes(plano(textos().temas.mcp.resumen)));
    t.pulsar(ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "mcp" }]);
});

test("preguntar otra cosa abre el campo, esc vuelve y enter envía", () => {
    const t = crear();
    t.pulsar(ARRIBA, ENTER);
    assert.ok(t.globo().includes(plano(textos().preguntaLibre)));
    t.pulsar(ESC);
    assert.equal(t.cerrada(), false);
    assert.ok(t.globo().includes(plano(textos().saludo)));
    t.pulsar(ENTER);
    t.pulsar(ENTER);
    assert.deepEqual(t.elegidas, []);
    t.pulsar(..."hola");
    t.pulsar(ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "pregunta", texto: "hola" }]);
});

test("lo buscado sin temas pasa a ser la pregunta", () => {
    const t = crear();
    t.pulsar(..."zzzz", ENTER, ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "pregunta", texto: "zzzz" }]);
});

test("sin modelo, null avisa y no envía", () => {
    const t = crear({ modelo: false });
    t.pulsar(ENTER);
    assert.deepEqual(t.elegidas, []);
    assert.ok(t.globo().includes(plano(textos().sinModelo)));
    t.pulsar(ARRIBA, ENTER, ..."hola", ENTER);
    assert.deepEqual(t.elegidas, []);
    assert.ok(t.globo().includes(plano(textos().sinModelo)));
});

test("el 0x08 borra lo buscado y, con la búsqueda vacía, cierra", () => {
    const t = crear();
    t.pulsar("m", "\x08");
    assert.equal(t.cerrada(), false);
    t.pulsar("\x08");
    assert.equal(t.cerrada(), true);
});

test("un clic en un tema lo elige", () => {
    const t = crear();
    const lineas = t.charla.render(66);
    const y = lineas.findIndex((l) => l.includes("What is a provider?"));
    t.charla.handleMouse({ type: "click", button: "left", x: 10, y } as never);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "proveedor" }]);
});
