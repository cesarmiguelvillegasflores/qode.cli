import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences } from "@earendil-works/pi-tui";
import { PET } from "../../src/comun/pet.ts";
import { lineasMascota } from "../../src/comun/null/movimiento.ts";
import { componer, fondoEn, marcar, mascara, transparentar } from "../../src/comun/transparencia.ts";
import { celdasDelMarco, enmarcar } from "../../src/comun/marco.ts";

const VERDE = "\x1b[48;2;0;80;0m";
const ROSA = "\x1b[38;2;200;150;200m";

// La celda de la máscara en la fila y columna de PET dentro de lineasMascota(0),
// que tiene una fila vacía arriba.
function celdaPet(f: number, c: number) {
    return mascara(lineasMascota(0))[f + 1]![c];
}

test("fuera de la silueta de null no se pinta; la cara sí", () => {
    const filas = mascara(lineasMascota(0));
    // La fila libre al flotar y la separación con el globo.
    assert.ok(filas[0]!.every((celda) => celda === "fuera"));
    assert.ok(filas.every((fila) => fila.at(-1) === "fuera"));
    // Las esquinas.
    assert.equal(celdaPet(0, 0), "fuera");
    assert.equal(celdaPet(6, 13), "fuera");
    // Los huecos de la cara, entre los ojos.
    assert.equal(PET[2]![8], " ");
    assert.equal(celdaPet(2, 8), "opaca");
    assert.equal(celdaPet(4, 8), "opaca");
});

test("los medios bloques del contorno toman el fondo de debajo, y los de la cara no", () => {
    // La oreja: «▄» con su mitad vacía arriba, hacia fuera.
    assert.equal(PET[0]![5], "▄");
    assert.equal(celdaPet(0, 5), "borde");
    // Los pies y la barbilla: «▀» con su mitad vacía abajo, hacia fuera.
    assert.equal(PET[6]![5], "▀");
    assert.equal(celdaPet(6, 5), "borde");
    assert.equal(celdaPet(5, 1), "borde");
    // Lo de arriba de la cara: «▀» con su mitad vacía abajo, hacia la cara.
    assert.equal(PET[1]![7], "▀");
    assert.equal(celdaPet(1, 7), "opaca");
    assert.equal(celdaPet(1, 5), "opaca");
    // Los bloques llenos.
    assert.equal(celdaPet(1, 2), "opaca");
});

test("el globo es opaco dentro de su borde y transparente fuera", () => {
    const globo = [
        " ╭─────╮",
        " │ hola│",
        "◀│     │",
        " ╰─────╯",
    ];
    const filas = mascara(globo);
    assert.equal(filas[0]![0], "fuera");
    assert.equal(filas[2]![0], "borde");
    assert.equal(filas[0]![1], "borde");
    assert.equal(filas[1]![7], "borde");
    assert.equal(filas[2]![3], "opaca");
    assert.equal(filas[1]![3], "opaca");
});

test("fondoEn sigue el fondo activo de la línea", () => {
    const linea = `ab${VERDE}cd\x1b[0mef\x1b[44mgh\x1b[49mij\x1b[48;5;22mkl`;
    assert.equal(fondoEn(linea, 0), "");
    assert.equal(fondoEn(linea, 2), VERDE);
    assert.equal(fondoEn(linea, 4), "");
    assert.equal(fondoEn(linea, 6), "\x1b[44m");
    assert.equal(fondoEn(linea, 8), "");
    assert.equal(fondoEn(linea, 10), "\x1b[48;5;22m");
    // Un color de texto no cambia el fondo.
    assert.equal(fondoEn(`${VERDE}${ROSA}xy`, 1), VERDE);
});

test("componer deja ver lo de debajo fuera y pone su fondo en los bordes", () => {
    const base = `${VERDE}${"x".repeat(10)}\x1b[0m`;
    const linea = `${ROSA}  ▄█ \x1b[39m`;
    const resultado = componer(base, linea, ["fuera", "fuera", "borde", "opaca", "fuera"], 3, 10);
    assert.equal(stripTerminalSequences(resultado), "xxxxx▄█xxx");
    // El medio bloque lleva el fondo verde; el bloque lleno, el de la terminal.
    const antesDelMedio = resultado.slice(0, resultado.indexOf("▄"));
    assert.ok(antesDelMedio.endsWith(VERDE));
    const antesDelLleno = resultado.slice(resultado.indexOf("▄") + 1, resultado.indexOf("█"));
    assert.ok(!antesDelLleno.includes(VERDE));
    // Lo de después del dibujo sigue verde.
    const despues = resultado.slice(resultado.indexOf("█") + 1);
    assert.ok(despues.includes(VERDE));
});

function tuiFalsa() {
    let llamadas = 0;
    const tui = {
        compositeLineAt: (_base: string, linea: string, _col: number, _ancho: number, _total: number) => {
            llamadas++;
            return linea;
        },
    };
    return { tui, llamadas: () => llamadas };
}

test("solo envuelve compositeLineAt una vez y las líneas marcadas se componen así", () => {
    const { tui, llamadas } = tuiFalsa();
    transparentar(tui);
    const envuelto = tui.compositeLineAt;
    transparentar(tui);
    assert.equal(tui.compositeLineAt, envuelto);
    const lineas = [`${ROSA} ▄ \x1b[39m`];
    marcar(lineas);
    const base = `${VERDE}xxxxx\x1b[0m`;
    assert.equal(stripTerminalSequences(tui.compositeLineAt(base, lineas[0]!, 1, 3, 5)), "xx▄xx");
    assert.equal(llamadas(), 0);
    // Las demás pasan al de Pi.
    tui.compositeLineAt(base, "otra sin marcar", 1, 4, 5);
    assert.equal(llamadas(), 1);
});

test("sin compositeLineAt no envuelve nada", () => {
    const tui = {};
    transparentar(tui);
    assert.deepEqual(Object.keys(tui), []);
});

test("el marco de los paneles: esquinas fuera, rayas sobre el fondo de debajo, interior opaco", () => {
    assert.deepEqual(celdasDelMarco(3, 4), [
        ["fuera", "borde", "borde", "fuera"],
        ["borde", "opaca", "opaca", "borde"],
        ["fuera", "borde", "borde", "fuera"],
    ]);
    const lineas = enmarcar(["  ab        ", "            "], 14, (t) => `${ROSA}${t}\x1b[39m`);
    assert.deepEqual(lineas.map(stripTerminalSequences), [" ▁▁▁▁▁▁▁▁▁▁▁▁ ", "▕  ab        ▏", "▕            ▏", " ▔▔▔▔▔▔▔▔▔▔▔▔ "]);
    // Sobre una línea verde: la esquina deja ver la base, la raya lleva su
    // fondo y el interior (los espacios del panel) no.
    const { tui } = tuiFalsa();
    transparentar(tui);
    const base = `${VERDE}${"x".repeat(16)}\x1b[0m`;
    const arriba = tui.compositeLineAt(base, lineas[0]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(arriba), "xx▁▁▁▁▁▁▁▁▁▁▁▁xx");
    // El fondo verde va entre el último reinicio y la raya.
    const antesDeLaRaya = arriba.slice(0, arriba.indexOf("▁"));
    assert.ok(antesDeLaRaya.slice(antesDeLaRaya.lastIndexOf("\x1b[0m")).includes(VERDE));
    const medio = tui.compositeLineAt(base, lineas[1]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(medio), "x▕  ab        ▏x");
    const interior = medio.slice(medio.indexOf("▕") + 1, medio.indexOf("ab"));
    assert.ok(!interior.includes(VERDE));
});
