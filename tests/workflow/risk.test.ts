import assert from "node:assert/strict";
import { test } from "node:test";
import { isVerified, riskyPaths } from "../../src/extensions/workflow/risk.ts";

test("the paths of permissions, data and delivery are risky; tests and prose are not", () => {
    const kinds = (...paths: string[]) => riskyPaths(paths.map((path) => `/p/${path}`), "/p").map((r) => r.kind);
    assert.deepEqual(kinds("src/auth/login.ts", "db/migrations/001.js", "package.json"), ["security", "data", "delivery"]);
    assert.deepEqual(kinds(".github/workflows/ci.yml", "requirements.txt", "prisma/schema.prisma"), [
        "delivery",
        "delivery",
        "data",
    ]);
    assert.deepEqual(kinds("src/authors.ts", "tests/auth.test.ts", "docs/en/permissions.md", "src/button.ts"), []);
});

test("a verification counts until something is edited again", () => {
    const result = (toolName: string, details?: object, isError = false) =>
        ({ type: "message", message: { role: "toolResult", toolName, details, isError } }) as never;
    const verifier = { agent: "verifier", status: "done" };
    const checked = result("qode_subagent", { runs: [verifier] });
    assert.ok(!isVerified([result("edit")]));
    assert.ok(isVerified([result("edit"), checked]));
    assert.ok(isVerified([checked, result("read"), result("edit", {}, true)]));
    assert.ok(!isVerified([checked, result("write")]));
    assert.ok(!isVerified([checked, result("qode_subagent", { runs: [{ agent: "writer", edited: ["a"] }] })]));
    // Along with a writer it may have looked too soon, and a stopped one did not finish.
    assert.ok(!isVerified([result("qode_subagent", { runs: [verifier, { agent: "writer", edited: ["a"] }] })]));
    assert.ok(!isVerified([result("qode_subagent", { runs: [{ agent: "verifier", status: "stopped" }] })]));
});
