import assert from "node:assert/strict";
import { test } from "node:test";
import { cumple, prohibe, reglasPara } from "../../src/extensions/permissions/rules.ts";

test("recuerda prefijos solo de las subórdenes que no ejecutan otra cosa", () => {
    assert.deepEqual(reglasPara("git commit -m x"), ["git commit *"]);
    assert.deepEqual(reglasPara("git add . && git commit -m x"), ["git add *", "git commit *"]);
    assert.deepEqual(reglasPara("npm run build 2>&1 | tail -5"), ["npm run build *"]);
    assert.deepEqual(reglasPara("cargo test -- --nocapture"), ["cargo test *"]);
    for (const exacto of [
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
        assert.deepEqual(reglasPara(exacto), [exacto]);
    }
});

test("un prefijo vale con más argumentos, y un comando exacto solo tal cual", () => {
    assert.ok(cumple("npm test -- --grep x", ["npm test *"]));
    assert.ok(!cumple("npm testx", ["npm test *"]));
    assert.ok(cumple("make test", ["make test"]));
    assert.ok(!cumple("make test && ls", ["make test"]));
    assert.ok(!cumple("npm test; rm a", ["npm test *"]));
    assert.ok(!cumple("make x", ["make *"]));
});

test("prohibir mira cada orden, aunque no se entienda el comando", () => {
    assert.ok(prohibe("ls && git push origin > x", ["git push *"]));
    assert.ok(prohibe("echo $(git push)", ["git push *"]));
    assert.ok(prohibe("make deploy", ["make deploy"]));
    assert.ok(!prohibe("git pull", ["git push *"]));
});
