import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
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

function crear({ modelo = true } = {}) {
    const elegidas: Eleccion[] = [];
    let cerrada = false;
    const charla = new Charla({
        opciones: opciones(),
        theme,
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

// Dentro de los bordes del globo.
const ANCHO = 56;

test("cada línea mide el ancho y no pasa del alto que le dan", () => {
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const modo of ["temas", "pregunta"]) {
            const { charla, pulsar } = crear();
            if (modo === "pregunta") {
                pulsar(ARRIBA, ENTER);
            }
            for (const alto of [3, 4, 5, 8, 13, 14, 20, 60]) {
                for (const ancho of [18, 38, ANCHO, 118]) {
                    const lineas = charla.dibujar(ancho, alto);
                    assert.ok(lineas.length <= alto, `${modo} ${ancho}x${alto}: ${lineas.length}`);
                    for (const linea of lineas) {
                        assert.equal(visibleWidth(linea), ancho, `${modo} ${ancho}x${alto}`);
                    }
                }
            }
        }
    }
});

test("la lista no salta al moverse ni al buscar, y la pregunta encoge el globo", () => {
    const { charla, pulsar } = crear();
    const alto = charla.dibujar(ANCHO, 30).length;
    const fila = () => charla.dibujar(ANCHO, 30).findIndex((l) => l.includes("Basics"));
    const primera = fila();
    const ancho = charla.ancho;
    pulsar(ABAJO);
    assert.equal(fila(), primera);
    pulsar(..."mcp");
    assert.equal(charla.ancho, ancho);
    assert.equal(charla.dibujar(ANCHO, 30).length, alto);
    pulsar(ARRIBA, ENTER);
    assert.ok(charla.dibujar(ANCHO, 30).length < alto);
});

test("con pocas filas, el aviso de que falta un modelo se sigue viendo", () => {
    const { charla, pulsar } = crear({ modelo: false });
    pulsar(ENTER);
    assert.match(charla.dibujar(ANCHO, 7).join(" "), /For this I need the agent/);
});

test("solo enseña las opciones, con el mismo margen por todos los lados", () => {
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        const { charla, globo, pulsar } = crear();
        pulsar(ABAJO);
        assert.equal(globo(), "");
        const lineas = charla.dibujar(charla.ancho, 35);
        // Se ven todas, y nada más que ellas, el campo y el pie.
        for (const { titulo } of opciones()) {
            assert.ok(lineas.some((l) => l.includes(titulo)), titulo);
        }
        assert.ok(!lineas.some((l) => /\d+\/\d+/.test(l)));
        assert.equal(lineas[0]!.trim(), "");
        assert.ok(lineas[1]!.includes(opciones()[0]!.grupo));
        assert.notEqual(lineas.at(-2)!.trim(), "");
        assert.equal(lineas.at(-1)!.trim(), "");
        // La línea más larga deja a la derecha lo mismo que a la izquierda.
        assert.equal(Math.min(...lineas.map((l) => l.length - l.trimEnd().length)), 3);
    }
});

test("si no caben todas, dice por cuál va", () => {
    const { charla } = crear();
    assert.ok(charla.dibujar(charla.ancho, 17).some((l) => l.includes(`1/${opciones().length}`)));
});

test("moverse con las flechas y elegir", () => {
    const t = crear();
    t.pulsar(ABAJO, ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "modelo" }]);
});

test("en español, buscar y elegir un tema", () => {
    ponerIdioma("es");
    const t = crear();
    t.pulsar(..."mcp", ENTER);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "mcp" }]);
});

test("preguntar otra cosa abre el campo, esc vuelve y enter envía", () => {
    const t = crear();
    t.pulsar(ARRIBA, ENTER);
    assert.ok(t.globo().includes(plano(textos().preguntaLibre)));
    t.pulsar(ESC);
    assert.equal(t.cerrada(), false);
    assert.equal(t.globo(), "");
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
    const lineas = t.charla.dibujar(ANCHO, 40);
    const y = lineas.findIndex((l) => l.includes("What is a provider?"));
    t.charla.handleMouse({ type: "click", button: "left", x: 10, y } as never);
    assert.deepEqual(t.elegidas, [{ tipo: "tema", id: "proveedor" }]);
});
