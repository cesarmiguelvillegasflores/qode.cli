import assert from "node:assert/strict";
import { test } from "node:test";
import { fromOldSession } from "../../src/shared/legacy.ts";

test("reads the field names of old sessions", () => {
    assert.deepEqual(fromOldSession({ tareas: [{ titulo: "tema", estado: "pending", nota: "bien" }] }), {
        tasks: [{ title: "tema", status: "pending", note: "bien" }],
    });
    assert.deepEqual(fromOldSession({ comando: "ls", estado: "bien", codigo: 0 }), { command: "ls", status: "ok", code: 0 });
    assert.deepEqual(fromOldSession({ tipo: "pregunta", texto: "tema" }), { kind: "question", text: "tema" });
});

test("leaves current data and anything else as it is", () => {
    const current = { tasks: [{ title: "a", status: "completed" }], approved: ["b"] };
    assert.deepEqual(fromOldSession(current), current);
    for (const value of [undefined, null, 3, "estado"]) {
        assert.equal(fromOldSession(value), value);
    }
});
