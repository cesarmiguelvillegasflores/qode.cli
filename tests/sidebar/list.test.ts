import assert from "node:assert/strict";
import { test } from "node:test";
import { move, isCurrent } from "../../src/extensions/sidebar/list.ts";

test("moverse no se sale de la lista, y si la elegida desaparece vuelve a la primera", () => {
    const option = (id: string) => ({ id, line: id });
    const list = { half: [option("a"), option("b")], down: [option("todos")] };
    assert.equal(move(list, "a", -1), "a");
    assert.equal(move(list, "a", 1), "b");
    assert.equal(move(list, "b", Infinity), "todos");
    assert.equal(isCurrent(list, "borrada"), "a");
});
