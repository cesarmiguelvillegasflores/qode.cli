import assert from "node:assert/strict";
import { test } from "node:test";
import { meets, forbids, rulesFor } from "../../src/extensions/permissions/rules.ts";

test("recuerda prefijos solo de las subórdenes que no ejecutan otra cosa", () => {
    assert.deepEqual(rulesFor("git commit -m x"), ["git commit *"]);
    assert.deepEqual(rulesFor("git add . && git commit -m x"), ["git add *", "git commit *"]);
    assert.deepEqual(rulesFor("npm run build 2>&1 | tail -5"), ["npm run build *"]);
    assert.deepEqual(rulesFor("cargo test -- --nocapture"), ["cargo test *"]);
    for (const exact of [
        "npx eslint .",
        "node a.js",
        "git rebase main",
        "git -C otra commit",
        "A=1 npm test",
        "npm test > salida",
        "npm test && make",
        "go test -exec sh ./...",
        "cargo build --config x",
    ]) {
        assert.deepEqual(rulesFor(exact), [exact]);
    }
});

test("un prefijo vale con más argumentos, y un comando exacto solo tal cual", () => {
    assert.ok(meets("npm test -- --grep x", ["npm test *"]));
    assert.ok(!meets("npm testx", ["npm test *"]));
    assert.ok(meets("make test", ["make test"]));
    assert.ok(!meets("make test && ls", ["make test"]));
    assert.ok(!meets("npm test; rm a", ["npm test *"]));
    assert.ok(!meets("make x", ["make *"]));
});

test("prohibir mira cada orden, aunque no se entienda el comando", () => {
    assert.ok(forbids("ls && git push origin > x", ["git push *"]));
    assert.ok(forbids("echo $(git push)", ["git push *"]));
    assert.ok(forbids("make deploy", ["make deploy"]));
    assert.ok(!forbids("git pull", ["git push *"]));
});
