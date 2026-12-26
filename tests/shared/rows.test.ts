import assert from "node:assert/strict";
import { test } from "node:test";
import { createRows, scroll } from "../../src/shared/rows.ts";

const item = (title: string, group: string) => ({ title, group });
const ITEMS = [item("a", "One"), item("b", "One"), item("c", "Two"), item("d", "Two")];
const ROWS = createRows(ITEMS, true);

test("puts each group's title and a line between groups", () => {
    assert.deepEqual(
        ROWS.map((f) => (f.kind === "item" ? f.item.title : f.kind === "group" ? f.text : "")),
        ["One", "a", "b", "", "Two", "c", "d"],
    );
    assert.equal(createRows(ITEMS, false).length, 4);
});

test("the chosen item is always in view", () => {
    for (let height = 1; height <= 9; height++) {
        let start = 0;
        for (const picked of [0, 1, 2, 3, 0, 3, 2, 1, 0]) {
            start = scroll(ROWS, picked, start, height);
            const visibleOnes = ROWS.slice(start, start + height);
            assert.ok(visibleOnes.some((f) => f.kind === "item" && f.index === picked), `${height}/${picked}`);
        }
        // On returning to the first one its group's title is seen too.
        assert.equal(start, height === 1 ? 1 : 0);
    }
});

test("does not fail without results", () => {
    assert.equal(scroll([], 0, 0, 5), 0);
});
