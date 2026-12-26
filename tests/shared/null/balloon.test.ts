import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { TEXT_WIDTH, TAIL_ROW, drawBalloon } from "../../../src/shared/null/balloon.ts";

const noColor = (_color: string, text: string) => text;
// Como el de la bienvenida.
const footer = (step: number, total: number) => ({
    help: step === total ? "enter done · ← back · esc skip" : "enter next · ← back · esc skip",
    counter: `${step}/${total}`,
});
const TEXT = "The folder qode works in. It reads files freely, but asks you before changing them.";

test("ajusta el texto dentro de un globo con borde fino, colita y pie", () => {
    const balloon = drawBalloon(TEXT, footer(3, 10), 120, noColor);
    assert.match(balloon[0]!, /^  ▁+ $/);
    assert.match(balloon.at(-1)!, /^  ▔+ $/);
    assert.match(balloon[TAIL_ROW]!, /^◀▕/);
    assert.match(balloon.at(-2)!, /▕ enter next · ← back · esc skip +3\/10 ▏$/);
    assert.equal(new Set(balloon.map(visibleWidth)).size, 1);
    assert.ok(visibleWidth(balloon[0]!) <= TEXT_WIDTH + 5);
    const text = balloon
        .slice(1, -3)
        .map((line) => line.slice(3, -2).trim())
        .join(" ");
    assert.equal(text, TEXT);
});

test("el último paso dice done y el pie cabe con números largos", () => {
    const balloon = drawBalloon("Bye.", footer(12, 12), 120, noColor);
    assert.match(balloon.at(-2)!, /enter done · ← back · esc skip +12\/12 ▏$/);
});

test("nunca supera el ancho disponible ni deja escapar secuencias", () => {
    for (let columnCount = 1; columnCount <= 60; columnCount++) {
        for (const line of drawBalloon(`${TEXT}\u001b[2J`, footer(10, 12), columnCount, noColor)) {
            assert.ok(visibleWidth(line) <= columnCount, `${columnCount}: ${line}`);
            assert.doesNotMatch(line, /\u001b/);
        }
    }
});

test("con más ancho de texto ocupa menos filas", () => {
    const narrow = drawBalloon(TEXT, footer(1, 2), 120, noColor);
    const width = drawBalloon(TEXT, footer(1, 2), 120, noColor, 80);
    assert.ok(width.length < narrow.length);
    assert.ok(width.every((line) => visibleWidth(line) <= 120));
});

test("el ancho mínimo del pie mantiene el globo igual entre pasos", () => {
    const short = drawBalloon("Hi.", { help: "a", counter: "1/2", width: 30 }, 120, noColor);
    assert.equal(visibleWidth(short[0]!), 30 + 5);
});

test("si el pie no cabe, va en varias líneas sin partir los trozos, y la cuenta al final", async () => {
    const { footerLines } = await import("../../../src/shared/null/balloon.ts");
    const footer = { help: "→ skip · ← back · esc exit · ctrl+h back to qode.cli", counter: "4/6" };
    const lines = footerLines(footer, 24);
    assert.ok(lines.every((line) => visibleWidth(line) <= 24));
    assert.match(lines.at(-1)!, /4\/6$/);
    // Los trozos enteros, sin el separador al cambiar de línea; la cuenta, si
    // no cabe en la última, debajo.
    assert.deepEqual(lines.map((l) => l.trimEnd()), [
        "→ skip · ← back",
        "esc exit",
        "ctrl+h back to qode.cli",
        "                     4/6",
    ]);
    assert.deepEqual(footerLines({ help: "corta", counter: "1/2" }, 12), ["corta    1/2"]);
});

test("los botones del pie dicen dónde están, para pulsarlos con el puntero", async () => {
    const footer = { help: "enter next · ← back · esc exit", counter: "1/3", actions: ["skip", "goBack", "exit"] };
    const buttons: { row: number; col: number; width: number; action: string }[] = [];
    const balloon = drawBalloon("Hi.", footer, 120, noColor, undefined, { buttons });
    assert.deepEqual(buttons.map(({ action }) => action), ["skip", "goBack", "exit"]);
    for (const { row, col, width, action } of buttons) {
        const text = { skip: "enter next", goBack: "← back", exit: "esc exit" }[action];
        assert.equal(balloon[row]!.slice(col, col + width), text);
    }
    // Sin acciones, no hay botones.
    const noOne: typeof buttons = [];
    drawBalloon("Hi.", { help: footer.help, counter: "1/3" }, 120, noColor, undefined, { buttons: noOne });
    assert.deepEqual(noOne, []);
});
