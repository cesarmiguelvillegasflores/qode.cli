import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { startWorkTool, updateWorkTool } from "../../src/extensions/workflow/tools.ts";
import type { Move, WorkToolOptions } from "../../src/extensions/workflow/tools.ts";
import type { WorkDetails } from "../../src/shared/work.ts";
import { nameOf, readMarks, storeOf } from "../../src/shared/snapshot.ts";
import { createRepository, execute } from "../shared/repository.ts";

const params = {
    name: "csv",
    title: "Export to CSV",
    objective: "Download the table",
    requirements: ["An Export button"],
    tasks: ["Add the button", "Write the file"],
};

// Answers each question with the option that `answers` picks.
function prepare(t: TestContext, answers: ((options: string[]) => string | undefined)[] = [], saved = true, suggestsDev = false) {
    const repository = createRepository(t);
    const { folder, git } = repository;
    t.after(() => rmSync(`${folder}-worktrees`, { recursive: true, force: true }));
    writeFileSync(join(folder, "a.txt"), "a\n");
    git("add", ".");
    git("commit", "-qm", "x");

    let current: WorkDetails | undefined;
    const moves: Move[] = [];
    const asked: { title: string; options: string[] }[] = [];
    const declined = new Set<string>();
    const options: WorkToolOptions = {
        run: execute,
        documentLanguage: () => "en",
        today: () => "2026-01-02",
        current: () => current?.name,
        adopt: (details) => (current = details),
        move: (move) => moves.push(move),
        canVerify: () => true,
        ...(suggestsDev && {
            dev: {
                declined: (project: string) => declined.has(project),
                decline: (project: string) => declined.add(project),
                changed: () => {},
            },
        }),
    };
    const entries: unknown[] = [];
    const ctx = {
        cwd: folder,
        hasUI: true,
        sessionManager: {
            getSessionFile: () => (saved ? "session.jsonl" : undefined),
            getBranch: () => entries,
        },
        ui: {
            select: async (title: string, choices: string[]) => {
                asked.push({ title, options: choices });
                return answers[asked.length - 1]?.(choices);
            },
        },
    };
    const start = (more: object = {}) =>
        (startWorkTool(options) as any).execute("1", { ...params, ...more }, undefined, undefined, ctx);
    const update = (changes: object) => (updateWorkTool(options) as any).execute("2", changes, undefined, undefined, ctx);
    return { folder, start, update, moves, asked, entries, current: () => current };
}

const readHead = (folder: string) => readFileSync(join(folder, ".git", "HEAD"), "utf8").trim().replace("ref: refs/heads/", "");
const first = (options: string[]) => options[0];
const second = (options: string[]) => options[1];

test("a branch and worktree are created with the document, and the conversation has to move", async (t) => {
    const { folder, start, moves, asked, current } = prepare(t, [first, first]);
    const result = await start();
    assert.deepEqual(asked[0]!.options, ["Create the branch feat/csv and work there", `Work here, on ${readHead(folder)}`, "Cancel"]);
    assert.equal(result.terminate, true);
    const worktree = join(`${folder}-worktrees`, "csv");
    assert.equal(moves[0]!.folder, worktree);
    assert.match(readFileSync(join(worktree, "odd", "tasks", "csv.md"), "utf8"), /- Branch: feat\/csv\n- Commits: after each task/);
    assert.deepEqual(current()!.tasks.map(({ title }) => title), params.tasks);
});

test("working here only writes the document, which update_work keeps", async (t) => {
    const { folder, start, update, moves } = prepare(t, [second, second]);
    const started = await start();
    assert.equal(started.terminate, undefined);
    assert.deepEqual(moves, []);
    const path = join(folder, "odd", "tasks", "csv.md");
    assert.match(readFileSync(path, "utf8"), /- Commits: only when asked/);

    const result = await update({ updates: [{ step: 1, status: "completed", evidence: "npm test" }] });
    assert.match(result.content[0].text, /1\. \[completed\] Add the button/);
    assert.match(readFileSync(path, "utf8"), /- \[x\] T1 — Add the button\n  - Evidence: npm test/);
    await assert.rejects(update({ updates: [{ step: 2, status: "completed" }] }), /without evidence/);
    // Without changes it only reads.
    assert.match((await update({})).content[0].text, /2\. \[pending\] Write the file/);

    await assert.rejects(start(), /already exists/);
});

test("cancelling creates nothing and stops the agent", async (t) => {
    const { folder, start, moves, current } = prepare(t, [() => undefined]);
    const result = await start();
    assert.equal(result.terminate, true);
    assert.deepEqual([moves, current()], [[], undefined]);
    assert.throws(() => readFileSync(join(folder, "odd", "tasks", "csv.md")), /ENOENT/);
});

test("without a saved conversation it only offers to work here, and says why", async (t) => {
    const { folder, start, asked } = prepare(t, [() => undefined], false);
    await start();
    assert.deepEqual(asked[0]!.options, [`Work here, on ${readHead(folder)}`, "Cancel"]);
    assert.match(asked[0]!.title, /No new branch: this conversation is not saved/);
});

test("without git it only offers to work here, and says why", async (t) => {
    const { start, asked, folder } = prepare(t, [() => undefined]);
    rmSync(join(folder, ".git"), { recursive: true, force: true });
    await start();
    assert.deepEqual(asked[0]!.options, ["Work here", "Cancel"]);
    assert.match(asked[0]!.title, /No new branch: this folder is not a git repository/);
});

test("if the model suggests working here, that comes first and a branch is still offered", async (t) => {
    const { folder, start, asked, moves } = prepare(t, [second, first]);
    const result = await start({ worktree: false });
    assert.deepEqual(asked[0]!.options, [`Work here, on ${readHead(folder)}`, "Create the branch feat/csv and work there", "Cancel"]);
    assert.match(asked[0]!.title, /suggests working here, without a new branch/);
    assert.equal(moves[0]!.branch, "feat/csv");
    assert.match(result.content[0].text, /The user chose a new branch/);
});

test("updating without a work says how to open one", async (t) => {
    const { update } = prepare(t);
    await assert.rejects(update({ log: "x" }), /No current work/);
    await assert.rejects(update({ name: "nothing", log: "x" }), /There is no odd\/tasks\/nothing\.md/);
});

test("a work of high risk is not closed without a verifier, unless the user says so", async (t) => {
    const { folder, start, update, asked, entries } = prepare(t, [second, second, first, second]);
    await start();
    const path = join(folder, "odd", "tasks", "csv.md");
    const done = (step: number) => ({ step, status: "completed", evidence: "npm test" });
    await update({ highRisk: true, updates: [done(1)] });
    assert.match(readFileSync(path, "utf8"), /- Commits: [^\n]*\n- Risk level: high\n\n## Specs/);
    assert.equal(asked.length, 2);

    await assert.rejects(update({ updates: [done(2)] }), /no verifier has approved it/);
    assert.deepEqual(asked[2]!.options, ["Verify it first", "Close it without approval"]);
    assert.match(readFileSync(path, "utf8"), /- \[ \] T2/);

    await update({ updates: [done(2)] });
    assert.match(readFileSync(path, "utf8"), /- \[x\] T2[^]*Closed without a verifier/);
    assert.equal(entries.length, 0);
});

test("a verifier that found problems does not close it, and the question says so", async (t) => {
    const { start, update, asked, entries } = prepare(t, [second, second, first]);
    await start();
    entries.push({
        type: "message",
        message: { role: "toolResult", toolName: "qode_subagent", details: { runs: [{ agent: "verifier", status: "done", verdict: "problems" }] } },
    });
    const both = [1, 2].map((step) => ({ step, status: "completed", evidence: "x" }));
    await assert.rejects(update({ highRisk: true, updates: both }), /no verifier has approved it/);
    assert.match(asked[2]!.title, /the verifier found problems/);
});

test("once verified, or with no risk, it closes without asking", async (t) => {
    const { start, update, asked, entries } = prepare(t, [second, second]);
    await start();
    entries.push({
        type: "message",
        message: { role: "toolResult", toolName: "qode_subagent", details: { runs: [{ agent: "verifier", status: "done", verdict: "verified" }] } },
    });
    await update({ highRisk: true, updates: [1, 2].map((step) => ({ step, status: "completed", evidence: "x" })) });
    assert.equal(asked.length, 2);
});

test("on main it suggests dev first, and works from it", async (t) => {
    const project = prepare(t, [first, second, second], true, true);
    const start = readHead(project.folder);
    await project.start();

    assert.deepEqual(project.asked[0]!.options, ["Create dev and work from it", `Keep working on ${start}`]);
    assert.equal(readHead(project.folder), "dev");
    assert.deepEqual(project.asked[1]!.options, ["Create the branch feat/csv and work there", "Work here, on dev", "Cancel"]);
});

test("staying on main is asked once", async (t) => {
    const project = prepare(t, [second, second, second, second, second], true, true);
    const start = readHead(project.folder);
    await project.start();
    await project.start({ name: "other" });

    assert.equal(readHead(project.folder), start);
    assert.equal(project.asked.filter(({ title }) => title.startsWith("Recommended")).length, 1);
});

test("starting a work saves what the files were, for the changes view", async (t) => {
    const { folder, start } = prepare(t, [second, second]);
    await start();
    const store = (await storeOf(execute, folder))!;
    assert.match((await readMarks(store, await nameOf(execute, folder))).task!, /^[0-9a-f]{40}$/);
});
