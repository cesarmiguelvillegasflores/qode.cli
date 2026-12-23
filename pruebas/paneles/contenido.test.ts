import assert from "node:assert/strict";
import { test } from "node:test";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { adaptar, ventana } from "../../src/extensiones/paneles/contenido.ts";
import type { Fila } from "../../src/extensiones/paneles/contenido.ts";

test("quita las rayas y las líneas vacías de más, y recuerda el origen", () => {
    const filas = adaptar(["\x1b[34m────\x1b[39m", "", "Título", "────", " ", "  uno", "", "────"]);
    assert.deepEqual(filas, [
        { texto: "Título", origen: 2 },
        { texto: "" },
        { texto: "  uno", origen: 5 },
    ]);
});

test("conserva la línea del cursor aunque esté vacía", () => {
    assert.equal(adaptar([CURSOR_MARKER, "uno"]).length, 2);
});

test("marca la fila elegida y le quita la flecha", () => {
    const filas = adaptar(["  uno", "\x1b[34m→ \x1b[39mdos", "  → tres"]);
    assert.deepEqual(filas[1], { texto: "\x1b[34m  \x1b[39mdos", origen: 1, elegida: true });
    assert.equal(filas.filter((fila) => fila.elegida).length, 1);
});

test("un texto anterior que imita la flecha no se marca", () => {
    const filas = adaptar([" → Allow", "", " → Block"]);
    assert.deepEqual(filas.map((fila) => fila.elegida), [undefined, undefined, true]);
});

test("la fila elegida siempre queda a la vista y cuenta lo que falta", () => {
    for (let alto = 1; alto <= 12; alto++) {
        for (let elegida = 0; elegida < 10; elegida++) {
            const filas = Array.from({ length: 10 }, (_, i): Fila =>
                i === elegida ? { texto: `${i}`, elegida: true } : { texto: `${i}` },
            );
            const v = ventana(filas, alto);
            assert.ok(v.filas.some((fila) => fila.elegida), `${alto}/${elegida}`);
            const avisos = (v.antes ? 1 : 0) + (v.despues ? 1 : 0);
            assert.equal(v.filas.length + avisos, Math.min(alto, 10));
            if (alto >= 3) {
                assert.equal(v.antes + v.filas.length + v.despues, 10);
            }
        }
    }
});
