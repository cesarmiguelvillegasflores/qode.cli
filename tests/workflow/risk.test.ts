import assert from "node:assert/strict";
import { test } from "node:test";
import { readVerdict } from "../../src/shared/subagents.ts";
import { riskyPaths, verdictSinceEdits } from "../../src/extensions/workflow/risk.ts";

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

test("authorization, tokens and sessions are security; authors, tokenizers and design tokens are not", () => {
    const risky = (paths: string[]) => riskyPaths(paths.map((path) => `/p/${path}`), "/p").map((r) => r.path);
    const security = ["src/authorization.ts", "src/authorise.ts", "lib/oauth.ts", "src/token.ts", "src/refreshTokens.ts", "src/session.ts"];
    assert.deepEqual(risky(security), security);
    assert.deepEqual(risky(["src/author.ts", "src/authority.ts", "src/tokenizer.ts", "styles/design-tokens.css"]), []);
});

test("an approval counts until something is edited again, and only a verdict of verified is one", () => {
    const result = (toolName: string, details?: object, isError = false) =>
        ({ type: "message", message: { role: "toolResult", toolName, details, isError } }) as never;
    const verifier = { agent: "verifier", status: "done", verdict: "verified" };
    const found = { ...verifier, verdict: "problems" };
    const checked = result("qode_subagent", { runs: [verifier] });
    assert.equal(verdictSinceEdits([result("edit")]), undefined);
    assert.equal(verdictSinceEdits([result("edit"), checked]), "verified");
    assert.equal(verdictSinceEdits([checked, result("read"), result("edit", {}, true)]), "verified");
    assert.equal(verdictSinceEdits([checked, result("write")]), undefined);
    assert.equal(verdictSinceEdits([checked, result("qode_subagent", { runs: [found] })]), "problems");
    assert.equal(verdictSinceEdits([result("qode_subagent", { runs: [verifier, found] })]), "problems");
    assert.equal(verdictSinceEdits([result("qode_subagent", { runs: [{ agent: "verifier", status: "done" }] })]), "unchecked");
    // Along with a writer it may have looked too soon, and a stopped one did not finish.
    assert.equal(verdictSinceEdits([checked, result("qode_subagent", { runs: [{ agent: "writer", edited: ["a"] }] })]), undefined);
    assert.equal(verdictSinceEdits([result("qode_subagent", { runs: [verifier, { agent: "writer", edited: ["a"] }] })]), undefined);
    assert.equal(verdictSinceEdits([result("qode_subagent", { runs: [{ agent: "verifier", status: "stopped" }] })]), undefined);
});

test("the verdict is the line that says only that", () => {
    assert.equal(readVerdict("VERDICT: verified\n\nRan npm test."), "verified");
    assert.equal(readVerdict("**Verdict:** Verified.\n"), "verified");
    assert.equal(readVerdict("## VERDICT: problems found\n- a.ts:1"), "problems");
    assert.equal(readVerdict("VERDICT: could not be checked"), "unchecked");
    assert.equal(readVerdict("VERDICT: verified, except the login"), "unchecked");
    assert.equal(readVerdict("Everything is verified."), "unchecked");
    assert.equal(readVerdict("It stopped."), "unchecked");
});
