import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorDocument } from "../../../src/shared/editor/document.ts";

const ODD = [
    "", "a", "a\n", "\n\n", "\ta\r\nb\nc\rd\r\n", "\ufeffhola\n", "sin salto final", "👩‍👩‍👧 e\u0301 日本\n", "\x1b[31m\u202e\n", "a\rb\n\r\r\n",
];

test("sin tocar nada, el archivo queda idéntico", () => {
    for (const content of ODD) {
        const document = new EditorDocument(content);
        assert.equal(document.content(), content);
        assert.equal(document.modified, false);
    }
});

test("cualquier serie de cambios se deshace y se rehace entera", () => {
    // Siempre la misma serie, para poder repetir un fallo.
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (const content of ODD) {
        for (let lap = 0; lap < 300; lap++) {
            const d = new EditorDocument(content);
            let lines = d.total;
            d.onChange = (_from, had, thereIs) => (lines += thereIs - had);
            const steps = [
                () => d.write("x"),
                () => d.write("ñ 日\r\nz"),
                () => d.skip(),
                () => d.indent(),
                () => d.unindent(),
                () => d.erase("before"),
                () => d.erase("after"),
                () => d.erase("wordBefore"),
                () => d.erase("wordAfter"),
                () => d.move("left", random(2) === 0),
                () => d.move("wordAfter", random(2) === 0),
                () => d.move("documentEnd", random(2) === 0),
                () => d.moveLines(random(5) - 2, random(2) === 0),
                () => d.selectAll(),
                () => d.undo(),
                () => d.redo(),
            ];
            for (let i = 0; i < 25; i++) {
                steps[random(steps.length)]!();
                assert.ok(d.cursor.line < d.total && d.cursor.col <= d.line(d.cursor.line).length);
                assert.equal(lines, d.total);
            }
            const end = d.content();
            let undone = 0;
            while (d.undo()) undone++;
            assert.equal(d.content(), content);
            assert.equal(d.modified, false);
            // Lo que ya estaba deshecho antes no cuenta.
            while (undone-- > 0) d.redo();
            assert.equal(d.content(), end);
        }
    }
});

test("lo escrito usa los finales de línea del archivo, y los demás no cambian", () => {
    const d = new EditorDocument("a\r\nb\nc");
    d.write("1\n2");
    assert.equal(d.content(), "1\r\n2a\r\nb\nc");
});

test("una palabra se deshace de una vez", () => {
    const d = new EditorDocument("");
    for (const letter of "hola mundo") {
        d.write(letter);
    }
    d.undo();
    assert.equal(d.content(), "hola ");
});

test("guardar marca ese estado, aunque después se deshaga", () => {
    const d = new EditorDocument("");
    d.write("a");
    const { content, confirm } = d.prepareSave();
    // Mientras se guardaba se siguió escribiendo.
    d.write("b");
    confirm();
    assert.equal(content, "a");
    assert.equal(d.modified, true);
    d.undo();
    assert.equal(d.modified, false);
    d.undo();
    assert.equal(d.modified, true);
});

test("la sangría es la del archivo", () => {
    const withTabs = new EditorDocument("a {\n\tb\n}");
    withTabs.goTo({ line: 1, col: 2 }, false);
    withTabs.skip();
    withTabs.indent();
    assert.equal(withTabs.content(), "a {\n\tb\n\t\t\n}");

    const withTwo = new EditorDocument("a\n  b\n\nc");
    withTwo.selectAll();
    withTwo.indent();
    assert.equal(withTwo.content(), "  a\n    b\n\n  c");
    withTwo.unindent();
    assert.equal(withTwo.content(), "a\n  b\n\nc");
});

test("el cursor salta los emojis enteros y recuerda su columna", () => {
    const d = new EditorDocument("👩‍👩‍👧x\n\n\tab");
    d.move("right", false);
    assert.equal(d.cursor.col, "👩‍👩‍👧".length);
    d.move("lineEnd", false);
    d.moveLines(1, false);
    assert.deepEqual(d.cursor, { line: 1, col: 0 });
    d.moveLines(-1, false);
    assert.equal(d.cursor.col, "👩‍👩‍👧x".length);
});
