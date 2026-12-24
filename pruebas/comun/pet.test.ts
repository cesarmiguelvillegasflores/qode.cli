import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { dibujoMini } from "../../src/comun/null/mini.ts";
import { ANCHO_MINI, ANCHO_PET, PET, PET_MINI, PET_MINI_BRAILLE, SPRITE } from "../../src/comun/pet.ts";

// Filas del sprite que representa cada media línea de texto. Casi todas son
// dos; los ojos usan tres medias líneas para conservar su forma.
const FILAS = [
    [0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10], [11, 12, 13],
    [14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24],
];

// Cada carácter son 2 × 2 cuartos; su posición aquí es la suma de los llenos:
// 1 y 2 arriba, 4 y 8 abajo.
const CUARTOS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█";

test("la mascota conserva las proporciones del sprite", () => {
    assert.ok(PET.every((linea) => linea.length === ANCHO_PET));
    assert.equal(SPRITE[0]?.length, ANCHO_PET * 2);
    // Media línea mide lo mismo que dos píxeles: 26 frente a 25 de alto.
    assert.ok(Math.abs(FILAS.length * 2 - SPRITE.length) <= 1);
    assert.equal(PET.length, Math.ceil(FILAS.length / 2));
});

test("la mascota coincide con el sprite salvo en unos pocos píxeles", () => {
    let distintos = 0;
    FILAS.forEach((filas, media) => {
        const linea = PET[Math.floor(media / 2)] ?? "";
        for (const fila of filas) {
            for (let x = 0; x < ANCHO_PET * 2; x++) {
                const cuartos = CUARTOS.indexOf(linea[Math.floor(x / 2)] ?? "");
                assert.notEqual(cuartos, -1);
                const lleno = (cuartos & (1 << ((media % 2) * 2 + (x % 2)))) !== 0;
                if (lleno !== (SPRITE[fila]?.[x] === "#")) {
                    distintos++;
                }
            }
        }
    });
    assert.ok(distintos <= 4, `${distintos} píxeles distintos`);
});

// Las filas del sprite que representa cada fila de puntos de la miniatura.
const FILAS_MINI = [0, 2, 4, 6, 8, 10, 12, 14, 15, 17, 19, 21, 23];

// Los puntos del sprite a la mitad: 14 × 13, uno por cada dos píxeles.
const PUNTOS = FILAS_MINI.map((fila) =>
    Array.from({ length: ANCHO_PET }, (_, x) => SPRITE[fila]!.slice(x * 2, x * 2 + 2).includes("#")),
);

// Los puntos (1 a 8, de izquierda a derecha y de arriba abajo) de cada celda.
const celda = (fila: number, col: number) =>
    [0, 1, 2, 3].flatMap((y) => [0, 1].filter((x) => PUNTOS[fila * 4 + y]?.[col * 2 + x]).map((x) => y * 2 + x + 1));

test("la miniatura en braille tiene exactamente los puntos del sprite", () => {
    // El bit de cada punto en braille, que los cuenta por columnas.
    const BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];
    PET_MINI_BRAILLE.forEach((linea, fila) => {
        assert.equal(visibleWidth(linea), ANCHO_MINI);
        [...linea].forEach((caracter, col) => {
            const bits = celda(fila, col).reduce((suma, punto) => suma | BITS[punto - 1]!, 0);
            assert.equal(caracter, bits === 0 ? " " : String.fromCodePoint(0x2800 + bits));
        });
    });
});

test("la miniatura en octantes tiene los mismos puntos", () => {
    // Los puntos de cada carácter usado, según su nombre en Unicode.
    const DIBUJADOS: Record<string, string> = {
        " ": "",
        "█": "12345678",
        "▄": "5678",
        "▌": "1357",
        "▐": "2468",
        "▙": "135678",
        "▟": "245678",
        "\u{1FB82}": "12",
        "\u{1FBE7}": "46",
        "\u{1CEA8}": "1",
        "\u{1CEAB}": "2",
        "\u{1CD24}": "1346",
        "\u{1CD27}": "56",
        "\u{1CD31}": "2456",
        "\u{1CD55}": "367",
        "\u{1CD6F}": "234567",
        "\u{1CDE4}": "1345678",
    };
    assert.equal(PET_MINI.length, Math.ceil(FILAS_MINI.length / 4));
    PET_MINI.forEach((linea, fila) => {
        assert.equal(visibleWidth(linea), ANCHO_MINI);
        [...linea].forEach((caracter, col) =>
            assert.equal(DIBUJADOS[caracter], celda(fila, col).join(""), `fila ${fila}, columna ${col}`),
        );
    });
});

test("usa octantes solo donde se sabe que se dibujan", () => {
    assert.equal(dibujoMini({ TERM: "xterm-256color", KITTY_WINDOW_ID: "1" }), PET_MINI);
    assert.equal(dibujoMini({ TERM: "foot" }), PET_MINI);
    assert.equal(dibujoMini({ TERM: "xterm-256color" }), PET_MINI_BRAILLE);
    assert.equal(dibujoMini({}), PET_MINI_BRAILLE);
});
