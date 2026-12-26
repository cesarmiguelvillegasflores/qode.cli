import assert from "node:assert/strict";
import { test } from "node:test";
import { meets, forbids, rulesFor } from "../../src/extensions/permissions/rules.ts";

test("remembers prefixes only of the subcommands that do not run something else", () => {
    assert.deepEqual(rulesFor("git commit -m x"), ["git commit *"]);
    assert.deepEqual(rulesFor("git add . && git commit -m x"), ["git add *", "git commit *"]);
    assert.deepEqual(rulesFor("npm run build 2>&1 | tail -5"), ["npm run build *"]);
    assert.deepEqual(rulesFor("cargo test -- --nocapture"), ["cargo test *"]);
    for (const exact of [
        "npx eslint .",
        "node a.js",
        "git rebase main",
        "git -C other commit",
        "A=1 npm test",
        "npm test > output",
        "npm test && make",
        "go test -exec sh ./...",
        "cargo build --config x",
    ]) {
        assert.deepEqual(rulesFor(exact), [exact]);
    }
});

test("a prefix holds with more arguments, and an exact command only as is", () => {
    assert.ok(meets("npm test -- --grep x", ["npm test *"]));
    assert.ok(!meets("npm testx", ["npm test *"]));
    assert.ok(meets("make test", ["make test"]));
    assert.ok(!meets("make test && ls", ["make test"]));
    assert.ok(!meets("npm test; rm a", ["npm test *"]));
    assert.ok(!meets("make x", ["make *"]));
});

test("forbidding looks at each command, even if the command line is not understood", () => {
    assert.ok(forbids("ls && git push origin > x", ["git push *"]));
    assert.ok(forbids("echo $(git push)", ["git push *"]));
    assert.ok(forbids("make deploy", ["make deploy"]));
    assert.ok(!forbids("git pull", ["git push *"]));
});
