import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences } from "@earendil-works/pi-tui";
import { PET } from "../../src/shared/pet.ts";
import { mascotLines } from "../../src/shared/null/motion.ts";
import { compose, backgroundAt, mark, mask, makeTransparent } from "../../src/shared/transparency.ts";
import { frameCells, frameLines } from "../../src/shared/frame.ts";

const GREEN = "\x1b[48;2;0;80;0m";
const PINK = "\x1b[38;2;200;150;200m";

// La celda de la máscara en la fila y columna de PET dentro de lineasMascota(0),
// que tiene una fila vacía arriba.
function petCell(f: number, c: number) {
    return mask(mascotLines(0))[f + 1]![c];
}

test("fuera de la silueta de null no se pinta; la cara sí", () => {
    const rows = mask(mascotLines(0));
    // La fila libre al flotar y la separación con el globo.
    assert.ok(rows[0]!.every((cell) => cell === "outside"));
    assert.ok(rows.every((row) => row.at(-1) === "outside"));
    // Las esquinas.
    assert.equal(petCell(0, 0), "outside");
    assert.equal(petCell(6, 13), "outside");
    // Los huecos de la cara, entre los ojos.
    assert.equal(PET[2]![8], " ");
    assert.equal(petCell(2, 8), "opaque");
    assert.equal(petCell(4, 8), "opaque");
});

test("los medios bloques del contorno toman el fondo de debajo, y los de la cara no", () => {
    // La oreja: «▄» con su mitad vacía arriba, hacia fuera.
    assert.equal(PET[0]![5], "▄");
    assert.equal(petCell(0, 5), "border");
    // Los pies y la barbilla: «▀» con su mitad vacía abajo, hacia fuera.
    assert.equal(PET[6]![5], "▀");
    assert.equal(petCell(6, 5), "border");
    assert.equal(petCell(5, 1), "border");
    // Lo de arriba de la cara: «▀» con su mitad vacía abajo, hacia la cara.
    assert.equal(PET[1]![7], "▀");
    assert.equal(petCell(1, 7), "opaque");
    assert.equal(petCell(1, 5), "opaque");
    // Los bloques llenos.
    assert.equal(petCell(1, 2), "opaque");
});

test("el globo es opaco dentro de su borde y transparente fuera", () => {
    const balloon = [
        " ╭─────╮",
        " │ hola│",
        "◀│     │",
        " ╰─────╯",
    ];
    const rows = mask(balloon);
    assert.equal(rows[0]![0], "outside");
    assert.equal(rows[2]![0], "border");
    assert.equal(rows[0]![1], "border");
    assert.equal(rows[1]![7], "border");
    assert.equal(rows[2]![3], "opaque");
    assert.equal(rows[1]![3], "opaque");
});

test("fondoEn sigue el fondo activo de la línea", () => {
    const line = `ab${GREEN}cd\x1b[0mef\x1b[44mgh\x1b[49mij\x1b[48;5;22mkl`;
    assert.equal(backgroundAt(line, 0), "");
    assert.equal(backgroundAt(line, 2), GREEN);
    assert.equal(backgroundAt(line, 4), "");
    assert.equal(backgroundAt(line, 6), "\x1b[44m");
    assert.equal(backgroundAt(line, 8), "");
    assert.equal(backgroundAt(line, 10), "\x1b[48;5;22m");
    // Un color de texto no cambia el fondo.
    assert.equal(backgroundAt(`${GREEN}${PINK}xy`, 1), GREEN);
});

test("componer deja ver lo de debajo fuera y pone su fondo en los bordes", () => {
    const base = `${GREEN}${"x".repeat(10)}\x1b[0m`;
    const line = `${PINK}  ▄█ \x1b[39m`;
    const result = compose(base, line, ["outside", "outside", "border", "opaque", "outside"], 3, 10);
    assert.equal(stripTerminalSequences(result), "xxxxx▄█xxx");
    // El medio bloque lleva el fondo verde; el bloque lleno, el de la terminal.
    const beforeHalf = result.slice(0, result.indexOf("▄"));
    assert.ok(beforeHalf.endsWith(GREEN));
    const beforeFull = result.slice(result.indexOf("▄") + 1, result.indexOf("█"));
    assert.ok(!beforeFull.includes(GREEN));
    // Lo de después del dibujo sigue verde.
    const after = result.slice(result.indexOf("█") + 1);
    assert.ok(after.includes(GREEN));
});

function fakeTui() {
    let calls = 0;
    const tui = {
        compositeLineAt: (_base: string, line: string, _col: number, _width: number, _total: number) => {
            calls++;
            return line;
        },
    };
    return { tui, calls: () => calls };
}

test("solo envuelve compositeLineAt una vez y las líneas marcadas se componen así", () => {
    const { tui, calls } = fakeTui();
    makeTransparent(tui);
    const wrapped = tui.compositeLineAt;
    makeTransparent(tui);
    assert.equal(tui.compositeLineAt, wrapped);
    const lines = [`${PINK} ▄ \x1b[39m`];
    mark(lines);
    const base = `${GREEN}xxxxx\x1b[0m`;
    assert.equal(stripTerminalSequences(tui.compositeLineAt(base, lines[0]!, 1, 3, 5)), "xx▄xx");
    assert.equal(calls(), 0);
    // Las demás pasan al de Pi.
    tui.compositeLineAt(base, "otra sin marcar", 1, 4, 5);
    assert.equal(calls(), 1);
});

test("sin compositeLineAt no envuelve nada", () => {
    const tui = {};
    makeTransparent(tui);
    assert.deepEqual(Object.keys(tui), []);
});

test("el marco de los paneles: esquinas fuera, rayas sobre el fondo de debajo, interior opaco", () => {
    assert.deepEqual(frameCells(3, 4), [
        ["outside", "border", "border", "outside"],
        ["border", "opaque", "opaque", "border"],
        ["outside", "border", "border", "outside"],
    ]);
    const lines = frameLines(["  ab        ", "            "], 14, (t) => `${PINK}${t}\x1b[39m`);
    assert.deepEqual(lines.map(stripTerminalSequences), [" ▁▁▁▁▁▁▁▁▁▁▁▁ ", "▕  ab        ▏", "▕            ▏", " ▔▔▔▔▔▔▔▔▔▔▔▔ "]);
    // Sobre una línea verde: la esquina deja ver la base, la raya lleva su
    // fondo y el interior (los espacios del panel) no.
    const { tui } = fakeTui();
    makeTransparent(tui);
    const base = `${GREEN}${"x".repeat(16)}\x1b[0m`;
    const up = tui.compositeLineAt(base, lines[0]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(up), "xx▁▁▁▁▁▁▁▁▁▁▁▁xx");
    // El fondo verde va entre el último reinicio y la raya.
    const beforeRule = up.slice(0, up.indexOf("▁"));
    assert.ok(beforeRule.slice(beforeRule.lastIndexOf("\x1b[0m")).includes(GREEN));
    const half = tui.compositeLineAt(base, lines[1]!, 1, 14, 16);
    assert.equal(stripTerminalSequences(half), "x▕  ab        ▏x");
    const inner = half.slice(half.indexOf("▕") + 1, half.indexOf("ab"));
    assert.ok(!inner.includes(GREEN));
});
