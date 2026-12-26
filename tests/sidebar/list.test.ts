import assert from "node:assert/strict";
import { test } from "node:test";
import { move, isCurrent } from "../../src/extensions/sidebar/list.ts";

test("moving does not leave the list, and if the chosen one disappears it goes back to the first", () => {
    const option = (id: string) => ({ id, line: id });
    const list = { half: [option("a"), option("b")], down: [option("todos")] };
    assert.equal(move(list, "a", -1), "a");
    assert.equal(move(list, "a", 1), "b");
    assert.equal(move(list, "b", Infinity), "todos");
    assert.equal(isCurrent(list, "borrada"), "a");
});
