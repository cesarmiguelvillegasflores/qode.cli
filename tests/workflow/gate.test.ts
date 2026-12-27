import assert from "node:assert/strict";
import { test } from "node:test";
import { isChange, isCommit, newRequest, refusal } from "../../src/extensions/workflow/gate.ts";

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
    const none = { unfinished: false, inProgress: false };
    const started = { unfinished: true, inProgress: true };
    assert.match(refusal(newRequest(), none)!, /qode_size_task/);
    // An unfinished work of before does not spare sizing what is asked now.
    assert.match(refusal(newRequest(), started)!, /qode_size_task/);
    assert.equal(refusal({ size: "small", documented: false }, none), undefined);
    assert.match(refusal({ size: "large", documented: false }, none)!, /qode_start_work/);
    assert.equal(refusal({ size: "large", documented: false }, started), undefined);
    assert.equal(refusal({ documented: true }, none), undefined);
});

test("with steps left, only a commit changes anything without one in progress", () => {
    const idle = { unfinished: true, inProgress: false };
    assert.match(refusal({ documented: true }, idle)!, /in_progress/);
    assert.match(refusal({ size: "large", documented: false }, idle)!, /in_progress/);
    assert.equal(refusal({ documented: true }, idle, true), undefined);
    // Something small asked in the middle of a work is not part of it.
    assert.equal(refusal({ size: "small", documented: false }, idle), undefined);
    for (const command of ["git commit -m x", "git add a b && git commit -m x", "cd web && git add ."]) {
        assert.ok(isCommit("bash", { command }), command);
    }
    assert.ok(!isCommit("bash", { command: "npm run build" }));
    assert.ok(!isCommit("write", { path: "a" }));
});
