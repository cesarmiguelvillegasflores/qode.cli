import assert from "node:assert/strict";
import { test } from "node:test";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { adapt, windowInfo } from "../../src/extensions/panels/content.ts";
import type { Row } from "../../src/extensions/panels/content.ts";

test("quita las rayas y las líneas vacías de más, y recuerda el origen", () => {
    const rows = adapt(["\x1b[34m────\x1b[39m", "", "Título", "────", " ", "  uno", "", "────"]);
    assert.deepEqual(rows, [
        { text: "Título", origin: 2 },
        { text: "" },
        { text: "  uno", origin: 5 },
    ]);
});

test("conserva la línea del cursor aunque esté vacía", () => {
    assert.equal(adapt([CURSOR_MARKER, "uno"]).length, 2);
});

test("marca la fila elegida y le quita la flecha", () => {
    const rows = adapt(["  uno", "\x1b[34m→ \x1b[39mdos", "  → tres"]);
    assert.deepEqual(rows[1], { text: "\x1b[34m  \x1b[39mdos", origin: 1, chosen: true });
    assert.equal(rows.filter((row) => row.chosen).length, 1);
});

test("un texto anterior que imita la flecha no se marca", () => {
    const rows = adapt([" → Allow", "", " → Block"]);
    assert.deepEqual(rows.map((row) => row.chosen), [undefined, undefined, true]);
});

test("la fila elegida siempre queda a la vista y cuenta lo que falta", () => {
    for (let height = 1; height <= 12; height++) {
        for (let chosen = 0; chosen < 10; chosen++) {
            const rows = Array.from({ length: 10 }, (_, i): Row =>
                i === chosen ? { text: `${i}`, chosen: true } : { text: `${i}` },
            );
            const v = windowInfo(rows, height);
            assert.ok(v.rows.some((row) => row.chosen), `${height}/${chosen}`);
            const notices = (v.before ? 1 : 0) + (v.after ? 1 : 0);
            assert.equal(v.rows.length + notices, Math.min(height, 10));
            if (height >= 3) {
                assert.equal(v.before + v.rows.length + v.after, 10);
            }
        }
    }
});
