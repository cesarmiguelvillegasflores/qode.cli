import assert from "node:assert/strict";
import { test } from "node:test";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { adapt, windowInfo } from "../../src/extensions/panels/content.ts";
import type { Row } from "../../src/extensions/panels/content.ts";

test("removes the rules and the extra empty lines, and remembers the origin", () => {
    const rows = adapt(["\x1b[34m────\x1b[39m", "", "Title", "────", " ", "  one", "", "────"]);
    assert.deepEqual(rows, [
        { text: "Title", origin: 2 },
        { text: "" },
        { text: "  one", origin: 5 },
    ]);
});

test("keeps the cursor's line even if empty", () => {
    assert.equal(adapt([CURSOR_MARKER, "one"]).length, 2);
});

test("marks the chosen row and removes its arrow", () => {
    const rows = adapt(["  one", "\x1b[34m→ \x1b[39mdos", "  → three"]);
    assert.deepEqual(rows[1], { text: "\x1b[34m  \x1b[39mdos", origin: 1, chosen: true });
    assert.equal(rows.filter((row) => row.chosen).length, 1);
});

test("an earlier text that imitates the arrow is not marked", () => {
    const rows = adapt([" → Allow", "", " → Block"]);
    assert.deepEqual(rows.map((row) => row.chosen), [undefined, undefined, true]);
});

test("the chosen row is always in view and what is missing is counted", () => {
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
