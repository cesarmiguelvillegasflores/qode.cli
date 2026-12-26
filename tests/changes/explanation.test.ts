import assert from "node:assert/strict";
import { test } from "node:test";
import { readLines } from "../../src/extensions/changes/diff.ts";
import { PartsReader, createRequest } from "../../src/extensions/changes/explanation.ts";

test("reads each cloud as it arrives, with the rows it talks about", () => {
    const reader = new PartsReader(20);
    assert.deepEqual(reader.append("[-] In sum"), []);
    assert.deepEqual(reader.append("mary.\n[3-5] Change **this**.\n- [7]: And "), [
        { text: "In summary.", span: undefined },
        { text: "Change this.", span: { from: 2, upTo: 4 } },
    ]);
    assert.deepEqual(reader.append("this.\n\nGoes on.\n"), [
        { text: "And this.", span: { from: 6, upTo: 6 } },
        { text: "Goes on.", span: { from: 6, upTo: 6 } },
    ]);
    assert.deepEqual(reader.append("[18-99] Goes over."), []);
    assert.deepEqual(reader.terminate(), [{ text: "Goes over.", span: { from: 17, upTo: 19 } }]);
    assert.deepEqual(reader.terminate(), []);
});

test("rows that do not exist are not pointed at, and without a mark it works too", () => {
    const read = (text: string) => new PartsReader(5).append(`${text}\n`);
    for (const marker of ["[0-2]", "[9]", "[4-2]"]) {
        assert.deepEqual(read(`${marker} Hello.`), [{ text: "Hello.", span: undefined }]);
    }
    assert.deepEqual(read("Hello."), [{ text: "Hello.", span: undefined }]);
    assert.deepEqual(read("```"), []);
});

test("what is long goes in several clouds without losing anything", () => {
    const phrases = Array.from({ length: 12 }, (_, i) => `This is sentence number ${i} of the explanation.`).join(" ");
    const words = "word ".repeat(80).trim();
    for (const text of [phrases, words]) {
        const parts = new PartsReader(5).append(`[1] ${text}\n`);
        assert.ok(parts.length > 1);
        assert.ok(parts.every((part) => part.text.length <= 240 && part.span?.from === 0));
        assert.equal(parts.map((part) => part.text).join(" "), text);
    }
});

test("sends the numbered file, the selection, what was asked and the language", () => {
    const lines = readLines(["@@ -1,2 +1,2 @@", " a", "-b", "+c"]).slice(1);
    const base = { file: { path: "a.ts", kind: "modified" as const }, lines, language: "es" as const };
    const { system, message } = createRequest({
        ...base,
        pointed: { from: 1, upTo: 2 },
        requests: [{ user: "Change b to c", agent: "On it" }],
    });
    assert.match(system, /Write in Spanish/);
    assert.match(message, /<file>\n1 {3}a\n2 - b\n3 \+ c\n<\/file>/);
    assert.match(message, /rows 2-3[^]*$/);
    assert.match(message, /User: Change b to c\nAgent: On it/);
    assert.match(createRequest({ ...base, requests: [] }).message, /not known who made/);
    const question = { text: "Why?", before: "It changed b." };
    assert.match(createRequest({ ...base, requests: [], question }).message, /<explained>\nIt changed b\.[^]*Why\?$/);
});

test("of a huge file sends the changes and what surrounds them, with a cap", () => {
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
