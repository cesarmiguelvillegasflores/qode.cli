import assert from "node:assert/strict";
import { test } from "node:test";
import { changeDocument, newDocument, readDocument } from "../../src/extensions/workflow/document.ts";

const work = {
    title: "Export to CSV",
    objective: "Download the table",
    branch: "feat/csv",
    eachTask: true,
    requirements: ['A button that says "Export"', "Two lines:\n## not a heading"],
    tasks: ["Add the button", "Write the file"],
};

const DATE = "2026-01-02";

test("a new document has its header, requirements, tasks, risk and log", () => {
    const text = newDocument(work, "en", DATE);
    assert.match(text, /^# Export to CSV\n\n- Objective: Download the table\n- Branch: feat\/csv\n- Commits: after each task\n/);
    assert.match(text, /## Specs\n\n- S1\. A button that says "Export"\n- S2\. Two lines:\n  ## not a heading\n/);
    assert.match(text, /## Tasks\n\n- \[ \] T1 — Add the button\n- \[ \] T2 — Write the file\n/);
    assert.match(text, /## Log\n\n- 2026-01-02: Work started\.\n$/);
    assert.deepEqual(readDocument(text), {
        title: "Export to CSV",
        tasks: [
            { title: "Add the button", status: "pending" },
            { title: "Write the file", status: "pending" },
        ],
    });
});

test("in Spanish it has Spanish headings, which are read the same", () => {
    const text = newDocument(work, "es", DATE);
    assert.match(text, /## Requisitos\n[^]*## Tareas\n[^]*## Riesgo\n\nSin evaluar\.\n\n## Registro\n/);
    const after = changeDocument(text, { updates: [{ step: 1, status: "completed", evidence: "npm test" }] }, DATE);
    assert.match(after, /- \[x\] T1 — Add the button\n  - Evidencia: npm test\n/);
    assert.equal(readDocument(after).tasks[0]!.status, "completed");
});

test("statuses, evidence, notes, new items, risk and log change only their lines", () => {
    const before = newDocument(work, "en", DATE).replace("## Specs", "Notes of mine.\n\n## Specs");
    let text = changeDocument(before, { updates: [{ step: 1, status: "in_progress", note: "half" }] }, DATE);
    assert.deepEqual(readDocument(text).tasks[0], { title: "Add the button", status: "in_progress", note: "half" });
    text = changeDocument(
        text,
        {
            updates: [{ step: 1, status: "completed", evidence: "3 passed", note: "done" }],
            add: ["Document it"],
            requirements: ["Also in Excel"],
            risk: "none",
            log: "Used the standard library",
        },
        DATE,
    );
    assert.match(text, /Notes of mine\.\n/);
    assert.match(text, /- \[x\] T1 — Add the button\n  - Note: done\n  - Evidence: 3 passed\n- \[ \] T2/);
    assert.match(text, /- S3\. Also in Excel\n\n## Tasks/);
    assert.match(text, /- \[ \] T3 — Document it\n\n## Risk\n\nnone\n\n## Log/);
    assert.match(text, /Work started\.\n- 2026-01-02: Used the standard library\n$/);
    // Reopening keeps what was proven.
    text = changeDocument(text, { updates: [{ step: 1, status: "pending" }] }, DATE);
    assert.match(text, /- \[ \] T1 — Add the button\n  - Note: done\n  - Evidence: 3 passed\n/);
});

test("a task is not done without evidence, and nothing changes", () => {
    const text = newDocument(work, "en", DATE);
    const done = { step: 1, status: "completed" as const };
    assert.throws(() => changeDocument(text, { log: "x", updates: [done] }, DATE), /without evidence/);
    assert.throws(() => changeDocument(text, { updates: [{ ...done, evidence: "  " }] }, DATE), /without evidence/);
    assert.throws(() => changeDocument(text, { updates: [{ ...done, step: 3, evidence: "x" }] }, DATE), /no task 3/);
});

test("a document written by hand or by another tool is read and completed", () => {
    const text = "# Fix\r\n\r\n## Tasks\r\n\r\n- [x] **T1 — Reproduce it.** Done.\r\n- [ ] T2: Fix it\r\n- [ ] no id\r\n";
    assert.deepEqual(readDocument(text).tasks.map((t) => [t.title, t.status]), [
        ["Reproduce it. Done.", "completed"],
        ["Fix it", "pending"],
        ["no id", "pending"],
    ]);
    const after = changeDocument(text, { add: ["More"], risk: "none", log: "a" }, DATE);
    assert.match(after, /- \[ \] no id\r\n- \[ \] T4 — More\r\n/);
    assert.match(after, /\r\n\r\n## Risk\r\n\r\nnone\r\n\r\n## Log\r\n\r\n- 2026-01-02: a\r\n$/);
});

test("the high risk mark is written once, and read in either language", () => {
    for (const [language, line] of [["en", "- Risk level: high"], ["es", "- Nivel de riesgo: alto"]] as const) {
        const text = newDocument({ title: "T", objective: "O", eachTask: true, requirements: ["r"], tasks: ["a"] }, language, "d");
        assert.equal(readDocument(text).highRisk, undefined);
        const marked = changeDocument(changeDocument(text, { highRisk: true }, "d"), { highRisk: true }, "d");
        assert.equal(marked.split(line).length, 2);
        assert.equal(readDocument(marked).highRisk, true);
    }
});

test("the approved plan is a section of its own, whose headings and lists are not read as the document's", () => {
    const plan = "# Export\n\n## Tasks\n\n- [ ] not a task\n\n## Tareas\n\n```sh\n# a comment\n```\n\n```\nnot closed";
    const text = newDocument({ ...work, plan }, "en", DATE);
    assert.match(text, /## Plan\n\n### Export\n\n### Tasks\n\n- \[ \] not a task\n\n### Tareas\n\n```sh\n# a comment\n```\n\n```\nnot closed\n```\n\n## Specs\n/);
    assert.deepEqual(readDocument(text).tasks.map(({ title }) => title), work.tasks);

    const changed = changeDocument(text, { updates: [{ step: 1, status: "completed", evidence: "seen" }], log: "done" }, DATE);
    assert.match(changed, /- \[x\] T1 — Add the button\n  - Evidence: seen/);
    assert.match(changed, /- \[ \] not a task/);
    assert.match(changed, /- 2026-01-02: done\n$/);
});
