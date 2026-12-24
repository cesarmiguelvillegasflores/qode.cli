import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { Bocadillo, DURACION_BROTE, brotar, sitioDelBocadillo } from "../../../src/comun/null/bocadillo.ts";
import type { Contenido } from "../../../src/comun/null/bocadillo.ts";

const PANTALLA = { filas: 40, columnas: 110 };
const MINIATURA = { id: "null", fila: 36, col: 1, ancho: 7, alto: 4 };

test("sale hacia donde hay más sitio, con la colita sobre el centro de null", () => {
    const encima = sitioDelBocadillo(MINIATURA, PANTALLA, 58);
    // Hasta la barra superior, sin taparla.
    assert.deepEqual(encima, { colita: { lado: "abajo", col: 3 }, col: 1, ancho: 58, altoMaximo: 35 });

    const arriba = { id: "null", fila: 1, col: 90, ancho: 14, alto: 8 };
    const debajo = sitioDelBocadillo(arriba, PANTALLA, 58);
    assert.equal(debajo.colita.lado, "arriba");
    assert.equal(debajo.col + debajo.ancho, 110);
    assert.equal(debajo.col + debajo.colita.col, 97);
    assert.equal(debajo.altoMaximo, 31);
});

test("cabe siempre en la pantalla", () => {
    for (const columnas of [20, 50, 80]) {
        for (const filas of [6, 14, 24]) {
            const sitio = sitioDelBocadillo({ ...MINIATURA, fila: filas - 4 }, { filas, columnas }, 58);
            assert.ok(sitio.col >= 0 && sitio.col + sitio.ancho <= columnas);
            assert.ok(sitio.altoMaximo >= 5);
        }
    }
});

test("al salir crece sin mover la colita de sitio", () => {
    const sitio = sitioDelBocadillo({ ...MINIATURA, col: 60 }, PANTALLA, 58);
    const punta = sitio.col + sitio.colita.col;
    let anterior = 0;
    for (const avance of [0, 0.25, 0.5, 0.75, 1]) {
        const { ancho, alto, col, colita } = brotar(sitio, 24, avance);
        assert.equal(col + colita.col, punta);
        assert.ok(ancho > anterior && alto <= 24);
        anterior = ancho;
    }
    const { ancho, alto, col, colita } = brotar(sitio, 24, 1);
    assert.deepEqual({ ancho, alto, col, colita }, { ancho: 58, alto: 24, col: sitio.col, colita: sitio.colita });
});

test("se dibuja pegado a null, lo sigue y pasa el puntero a su contenido", (t) => {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    const eventos: TuiMouseEvent[] = [];
    const contenido: Contenido = {
        focused: false,
        dibujar: (ancho) => ["hola".padEnd(ancho), "adiós".padEnd(ancho)],
        handleInput() {},
        handleMouse: (evento) => void eventos.push(evento),
    };
    let nulo = MINIATURA;
    let pedidos = 0;
    const globo = new Bocadillo({
        tui: { terminal: { rows: 40, columns: 110 }, requestRender: () => pedidos++ } as unknown as TUI,
        contenido,
        ancho: 30,
        nulo: () => nulo,
        borde: (texto) => texto,
    });
    const dibujar = () => {
        const ancho = globo.opciones.width as number;
        const lineas = globo.render(ancho);
        assert.ok(lineas.every((linea) => visibleWidth(linea) === ancho));
        return lineas;
    };
    // Mientras sale, vacío y sin puntero.
    assert.doesNotMatch(dibujar().join(""), /hola/);
    globo.handleMouse({ type: "click", button: "left", x: 5, y: 1, width: 30 } as TuiMouseEvent);
    assert.equal(eventos.length, 0);

    t.mock.timers.tick(DURACION_BROTE + 20);
    const lineas = dibujar();
    assert.match(lineas[1]!, /hola/);
    assert.match(lineas.at(-1)!, /^ ▔▔▼▔+ $/);
    assert.equal(globo.opciones.row, 36 - lineas.length);
    // Ya no pide más fotogramas.
    const hasta = pedidos;
    t.mock.timers.tick(500);
    assert.equal(pedidos, hasta);

    globo.handleMouse({ type: "click", button: "left", x: 5, y: 2, width: 30 } as TuiMouseEvent);
    assert.equal(eventos[0]?.y, 1);
    assert.equal(eventos[0]?.x, 4);

    nulo = { ...MINIATURA, fila: 2, alto: 8 };
    assert.match(dibujar()[0]!, /▲/);
    assert.equal(globo.opciones.row, 10);
});
