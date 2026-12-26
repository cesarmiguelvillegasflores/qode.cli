import assert from "node:assert/strict";
import { test } from "node:test";
import { wrapMethod } from "../../src/shared/wrap.ts";

class Base {
    name = "base";
    draw(width: number) {
        return `${this.name}${width}`;
    }
    optional?: (x: number) => number;
}

test("the last layer stays outermost and they are removed in any order", () => {
    for (const order of [[0, 1], [1, 0]]) {
        const obj = new Base();
        const remove = [
            wrapMethod(obj, "draw", (next) => (width) => `a(${next(width - 1)})`),
            wrapMethod(obj, "draw", (next) => (width) => `b(${next(width - 1)})`),
        ];
        assert.equal(obj.draw(9), "b(a(base7))");
        remove[order[0]!]!();
        remove[order[0]!]!();
        assert.equal(obj.draw(9), order[0] === 0 ? "b(base8)" : "a(base8)");
        remove[order[1]!]!();
        assert.equal(obj.draw(9), "base9");
        assert.ok(!Object.hasOwn(obj, "draw"));
    }
});

test("restores the own method and accepts a missing one", () => {
    const obj = new Base();
    const own = () => "propio";
    obj.draw = own;
    const remove = wrapMethod(obj, "draw", (next) => (width) => `[${next(width)}]`);
    assert.equal(obj.draw(1), "[propio]");
    remove();
    assert.equal(obj.draw, own);

    const removeOptional = wrapMethod(obj, "optional", (next) => (x) => next(x) ?? 5);
    assert.equal(obj.optional!(1), 5);
    removeOptional();
    assert.equal(obj.optional, undefined);
});
