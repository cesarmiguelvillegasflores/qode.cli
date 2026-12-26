import assert from "node:assert/strict";
import { test } from "node:test";
import { readLines } from "../../src/extensions/changes/diff.ts";
import { PartsReader, createRequest } from "../../src/extensions/changes/explanation.ts";

test("lee cada nube según llega, con las filas de las que habla", () => {
    const reader = new PartsReader(20);
    assert.deepEqual(reader.append("[-] En resu"), []);
    assert.deepEqual(reader.append("men.\n[3-5] Cambia **esto**.\n- [7]: Y "), [
        { text: "En resumen.", span: undefined },
        { text: "Cambia esto.", span: { from: 2, upTo: 4 } },
    ]);
    assert.deepEqual(reader.append("esto.\n\nSigue.\n"), [
        { text: "Y esto.", span: { from: 6, upTo: 6 } },
        { text: "Sigue.", span: { from: 6, upTo: 6 } },
    ]);
    assert.deepEqual(reader.append("[18-99] Se pasa."), []);
    assert.deepEqual(reader.terminate(), [{ text: "Se pasa.", span: { from: 17, upTo: 19 } }]);
    assert.deepEqual(reader.terminate(), []);
});

test("unas filas que no existen no se señalan, y sin marca también vale", () => {
    const read = (text: string) => new PartsReader(5).append(`${text}\n`);
    for (const marker of ["[0-2]", "[9]", "[4-2]"]) {
        assert.deepEqual(read(`${marker} Hola.`), [{ text: "Hola.", span: undefined }]);
    }
    assert.deepEqual(read("Hola."), [{ text: "Hola.", span: undefined }]);
    assert.deepEqual(read("```"), []);
});

test("lo largo va en varias nubes sin perder nada", () => {
    const phrases = Array.from({ length: 12 }, (_, i) => `Esta es la frase número ${i} de la explicación.`).join(" ");
    const words = "palabra ".repeat(80).trim();
    for (const text of [phrases, words]) {
        const parts = new PartsReader(5).append(`[1] ${text}\n`);
        assert.ok(parts.length > 1);
        assert.ok(parts.every((part) => part.text.length <= 240 && part.span?.from === 0));
        assert.equal(parts.map((part) => part.text).join(" "), text);
    }
});

test("manda el archivo numerado, lo señalado, lo que se pidió y el idioma", () => {
    const lines = readLines(["@@ -1,2 +1,2 @@", " a", "-b", "+c"]).slice(1);
    const base = { file: { path: "a.ts", kind: "modified" as const }, lines, language: "es" as const };
    const { system, message } = createRequest({
        ...base,
        pointed: { from: 1, upTo: 2 },
        requests: [{ user: "Cambia b por c", agent: "Voy" }],
    });
    assert.match(system, /Write in Spanish/);
    assert.match(message, /<file>\n1 {3}a\n2 - b\n3 \+ c\n<\/file>/);
    assert.match(message, /rows 2-3[^]*$/);
    assert.match(message, /User: Cambia b por c\nAgent: Voy/);
    assert.match(createRequest({ ...base, requests: [] }).message, /not known who made/);
    const question = { text: "¿Por qué?", before: "Cambió b." };
    assert.match(createRequest({ ...base, requests: [], question }).message, /<explained>\nCambió b\.[^]*¿Por qué\?$/);
});

test("de un archivo enorme manda los cambios y lo que los rodea, con un tope", () => {
    const line = "x".repeat(90);
    const lines = Array.from({ length: 5000 }, (_, i) => ({
        kind: i === 3000 ? ("more" as const) : ("equal" as const),
        num: i + 1,
        text: line,
    }));
    const base = { file: { path: "a.ts", kind: "modified" as const }, requests: [], language: "en" as const };
    const { message } = createRequest({ ...base, lines });
    assert.match(message, /<file>\n…\n2989 {3}x/);
    assert.match(message, /\n3001 \+ x/);
    assert.doesNotMatch(message, /\n3014 /);
    const all = lines.map((l) => ({ ...l, kind: "more" as const }));
    const { message: cut } = createRequest({ ...base, lines: all });
    assert.ok(cut.length < 45_000);
    assert.match(cut, /cut: the rest is too long/);
});
