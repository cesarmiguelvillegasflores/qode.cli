import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ANCHO_TEXTO, FILA_COLITA, dibujarGlobo } from "../../../src/shared/null/balloon.ts";

const sinColor = (_color: string, texto: string) => texto;
// Como el de la bienvenida.
const pie = (paso: number, total: number) => ({
    ayuda: paso === total ? "enter done · ← back · esc skip" : "enter next · ← back · esc skip",
    cuenta: `${paso}/${total}`,
});
const TEXTO = "The folder qode works in. It reads files freely, but asks you before changing them.";

test("ajusta el texto dentro de un globo con borde fino, colita y pie", () => {
    const globo = dibujarGlobo(TEXTO, pie(3, 10), 120, sinColor);
    assert.match(globo[0]!, /^  ▁+ $/);
    assert.match(globo.at(-1)!, /^  ▔+ $/);
    assert.match(globo[FILA_COLITA]!, /^◀▕/);
    assert.match(globo.at(-2)!, /▕ enter next · ← back · esc skip +3\/10 ▏$/);
    assert.equal(new Set(globo.map(visibleWidth)).size, 1);
    assert.ok(visibleWidth(globo[0]!) <= ANCHO_TEXTO + 5);
    const texto = globo
        .slice(1, -3)
        .map((linea) => linea.slice(3, -2).trim())
        .join(" ");
    assert.equal(texto, TEXTO);
});

test("el último paso dice done y el pie cabe con números largos", () => {
    const globo = dibujarGlobo("Bye.", pie(12, 12), 120, sinColor);
    assert.match(globo.at(-2)!, /enter done · ← back · esc skip +12\/12 ▏$/);
});

test("nunca supera el ancho disponible ni deja escapar secuencias", () => {
    for (let columnas = 1; columnas <= 60; columnas++) {
        for (const linea of dibujarGlobo(`${TEXTO}\u001b[2J`, pie(10, 12), columnas, sinColor)) {
            assert.ok(visibleWidth(linea) <= columnas, `${columnas}: ${linea}`);
            assert.doesNotMatch(linea, /\u001b/);
        }
    }
});

test("con más ancho de texto ocupa menos filas", () => {
    const estrecho = dibujarGlobo(TEXTO, pie(1, 2), 120, sinColor);
    const ancho = dibujarGlobo(TEXTO, pie(1, 2), 120, sinColor, 80);
    assert.ok(ancho.length < estrecho.length);
    assert.ok(ancho.every((linea) => visibleWidth(linea) <= 120));
});

test("el ancho mínimo del pie mantiene el globo igual entre pasos", () => {
    const corto = dibujarGlobo("Hi.", { ayuda: "a", cuenta: "1/2", ancho: 30 }, 120, sinColor);
    assert.equal(visibleWidth(corto[0]!), 30 + 5);
});

test("si el pie no cabe, va en varias líneas sin partir los trozos, y la cuenta al final", async () => {
    const { lineasDelPie } = await import("../../../src/shared/null/balloon.ts");
    const pie = { ayuda: "→ skip · ← back · esc exit · ctrl+h back to qode.cli", cuenta: "4/6" };
    const lineas = lineasDelPie(pie, 24);
    assert.ok(lineas.every((linea) => visibleWidth(linea) <= 24));
    assert.match(lineas.at(-1)!, /4\/6$/);
    // Los trozos enteros, sin el separador al cambiar de línea; la cuenta, si
    // no cabe en la última, debajo.
    assert.deepEqual(lineas.map((l) => l.trimEnd()), [
        "→ skip · ← back",
        "esc exit",
        "ctrl+h back to qode.cli",
        "                     4/6",
    ]);
    assert.deepEqual(lineasDelPie({ ayuda: "corta", cuenta: "1/2" }, 12), ["corta    1/2"]);
});

test("los botones del pie dicen dónde están, para pulsarlos con el puntero", async () => {
    const pie = { ayuda: "enter next · ← back · esc exit", cuenta: "1/3", acciones: ["saltar", "volver", "salir"] };
    const botones: { fila: number; col: number; ancho: number; accion: string }[] = [];
    const globo = dibujarGlobo("Hi.", pie, 120, sinColor, undefined, { botones });
    assert.deepEqual(botones.map(({ accion }) => accion), ["saltar", "volver", "salir"]);
    for (const { fila, col, ancho, accion } of botones) {
        const texto = { saltar: "enter next", volver: "← back", salir: "esc exit" }[accion];
        assert.equal(globo[fila]!.slice(col, col + ancho), texto);
    }
    // Sin acciones, no hay botones.
    const ninguno: typeof botones = [];
    dibujarGlobo("Hi.", { ayuda: pie.ayuda, cuenta: "1/3" }, 120, sinColor, undefined, { botones: ninguno });
    assert.deepEqual(ninguno, []);
});
