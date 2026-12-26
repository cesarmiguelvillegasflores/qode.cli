import assert from "node:assert/strict";
import { test } from "node:test";
import { isChange, newRequest, refusal } from "../../src/extensions/workflow/gate.ts";

test("writing, editing and commands that do more than read are changes", () => {
    for (const tool of ["write", "edit", "powershell"]) {
        assert.ok(isChange(tool, {}), tool);
    }
    for (const command of ["npm run build", "cat > a.js <<'EOF'\nx\nEOF", "git commit -m x", "cat a | tee b"]) {
        assert.ok(isChange("bash", { command }), command);
        assert.ok(isChange("bash_background", { command }), command);
    }
    for (const command of ["ls", "git status", "cat a.js | head -5"]) {
        assert.ok(!isChange("bash", { command }), command);
    }
    assert.ok(!isChange("read", { path: "a" }));
    assert.ok(!isChange("qode_start_work", {}));
    // Sending a writer is a change; reading or checking is not.
    assert.ok(isChange("qode_subagent", { tasks: [{ agent: "explorer" }, { agent: "writer" }] }));
    assert.ok(!isChange("qode_subagent", { tasks: [{ agent: "verifier" }] }));
});

test("nothing changes until it is sized, and a large task until it has its document", () => {
    assert.match(refusal(newRequest(), false)!, /qode_size_task/);
    // An unfinished work of before does not spare sizing what is asked now.
    assert.match(refusal(newRequest(), true)!, /qode_size_task/);
    assert.equal(refusal({ size: "small", documented: false }, false), undefined);
    assert.match(refusal({ size: "large", documented: false }, false)!, /qode_start_work/);
    assert.equal(refusal({ size: "large", documented: false }, true), undefined);
    assert.equal(refusal({ documented: true }, false), undefined);
});
