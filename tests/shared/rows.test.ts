import assert from "node:assert/strict";
import { test } from "node:test";
import { createRows, scroll } from "../../src/shared/rows.ts";

const item = (title: string, group: string) => ({ title, group });
const ITEMS = [item("a", "Uno"), item("b", "Uno"), item("c", "Dos"), item("d", "Dos")];
const ROWS = createRows(ITEMS, true);

test("pone el título de cada grupo y una línea entre grupos", () => {
    assert.deepEqual(
        ROWS.map((f) => (f.kind === "item" ? f.item.title : f.kind === "group" ? f.text : "")),
        ["Uno", "a", "b", "", "Dos", "c", "d"],
    );
    assert.equal(createRows(ITEMS, false).length, 4);
});

test("el elemento elegido siempre está a la vista", () => {
    for (let height = 1; height <= 9; height++) {
        let start = 0;
        for (const picked of [0, 1, 2, 3, 0, 3, 2, 1, 0]) {
            start = scroll(ROWS, picked, start, height);
            const visibleOnes = ROWS.slice(start, start + height);
            assert.ok(visibleOnes.some((f) => f.kind === "item" && f.index === picked), `${height}/${picked}`);
        }
        // Al volver al primero se ve también el título de su grupo.
        assert.equal(start, height === 1 ? 1 : 0);
    }
});

test("no falla sin resultados", () => {
    assert.equal(scroll([], 0, 0, 5), 0);
});
