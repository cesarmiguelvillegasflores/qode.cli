import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    const worktree = join(folder, ".qode", "worktrees", "csv");
    assert.equal(moves[0]!.folder, worktree);
    assert.match(readFileSync(join(worktree, "odd", "tasks", "csv.md"), "utf8"), /- Branch: feat\/csv\n- Commits: after each task/);
    assert.deepEqual(current()!.tasks.map(({ title }) => title), params.tasks);
});

// A repository with an identity of its own, as git needs to commit, and a file not committed.
function prepareDirty(t: TestContext, answers: ((options: string[]) => string | undefined)[]) {
    const project = prepare(t, answers);
    const git = (...args: string[]) => String(execFileSync("git", args, { cwd: project.folder })).trim();
    git("config", "user.name", "Ana");
    git("config", "user.email", "ana@example.com");
    git("config", "commit.gpgsign", "false");
    writeFileSync(join(project.folder, "app.js"), "app\n");
    const worktree = join(project.folder, ".qode", "worktrees", "csv");
    return { ...project, git, worktree };
}

test("with changes not committed it says which, and commits them before the worktree", async (t) => {
    const { git, worktree, start, asked } = prepareDirty(t, [first, first, first]);
    const result = await start();

    assert.match(asked[1]!.title, /^1 uncommitted file[^]*\n  app\.js$/);
    assert.deepEqual(asked[1]!.options, ["Commit them first and create the worktree", "Create the worktree without them", "Cancel"]);
    assert.equal(git("log", "-1", "--format=%s"), "Save pending changes before: Export to CSV");
    assert.equal(git("status", "--porcelain"), "");
    assert.ok(existsSync(join(worktree, "app.js")));
    assert.match(result.content[0].text, /committed first/);
});

test("the worktree can be created without them, and the model is told not to bring them", async (t) => {
    const { git, worktree, start } = prepareDirty(t, [first, second, first]);
    const result = await start();

    assert.equal(git("log", "-1", "--format=%s"), "x");
    assert.equal(git("status", "--porcelain"), "?? app.js");
    assert.ok(!existsSync(join(worktree, "app.js")));
    assert.match(result.content[0].text, /left 1 uncommitted files[^]*do not copy them/);
});

test("cancelling after asking to commit leaves no commit and no worktree", async (t) => {
    for (const answers of [[first, () => "Cancel"], [first, first, () => undefined]]) {
        const { git, worktree, start } = prepareDirty(t, answers);
        await start();
        assert.equal(git("log", "-1", "--format=%s"), "x");
        assert.ok(!existsSync(worktree));
    }
});

test("working here asks nothing about them", async (t) => {
    const { start, asked } = prepareDirty(t, [second, second]);
    await start();
    assert.equal(asked.length, 2);
});

test("working here only writes the document, which update_work keeps", async (t) => {
    const { folder, start, update, moves } = prepare(t, [second, second]);
    const started = await start();
    assert.equal(started.terminate, undefined);
    assert.deepEqual(moves, []);
    const path = join(folder, "odd", "tasks", "csv.md");
    assert.match(readFileSync(path, "utf8"), /- Commits: only when asked/);

    await update({ updates: [{ step: 1, status: "in_progress" }] });
    const result = await update({ updates: [{ step: 1, status: "completed", evidence: "npm test" }] });
    assert.match(result.content[0].text, /1\. \[completed\] Add the button/);
    assert.match(readFileSync(path, "utf8"), /- \[x\] T1 — Add the button\n  - Evidence: npm test/);
    await update({ updates: [{ step: 2, status: "in_progress" }] });
    await assert.rejects(update({ updates: [{ step: 2, status: "completed" }] }), /without evidence/);
    // Without changes it only reads.
    assert.match((await update({})).content[0].text, /2\. \[in_progress\] Write the file/);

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

// The first step of a work of high risk done and the second one started: the next closes it.
async function closeFirst(update: (changes: Record<string, unknown>) => Promise<unknown>) {
    await update({ highRisk: true, updates: [{ step: 1, status: "in_progress" }] });
    await update({ updates: [{ step: 1, status: "completed", evidence: "x" }, { step: 2, status: "in_progress" }] });
}

test("the steps are completed one at a time, each after being in progress", async (t) => {
    const { start, update } = prepare(t, [second, second]);
    await start();
    const completed = (step: number) => ({ step, status: "completed", evidence: "x" });
    const begun = (step: number) => ({ step, status: "in_progress" });
    await assert.rejects(update({ updates: [completed(1)] }), /was not in progress/);
    await assert.rejects(update({ updates: [begun(1), begun(2)] }), /Only one step/);
    await update({ updates: [begun(1)] });
    await assert.rejects(update({ updates: [completed(1), completed(2)] }), /one step per call/);
    await update({ updates: [completed(1), begun(2)] });
    await update({ updates: [completed(2)] });
});

test("a work of high risk is not closed without a verifier, unless the user says so", async (t) => {
    const { folder, start, update, asked, entries } = prepare(t, [second, second, first, second]);
    await start();
    const path = join(folder, "odd", "tasks", "csv.md");
    const done = (step: number) => ({ step, status: "completed", evidence: "npm test" });
    const begin = (step: number) => update({ updates: [{ step, status: "in_progress" }] });
    await begin(1);
    await update({ highRisk: true, updates: [done(1)] });
    await begin(2);
    assert.match(readFileSync(path, "utf8"), /- Commits: [^\n]*\n- Risk level: high\n\n## Specs/);
    assert.equal(asked.length, 2);

    await assert.rejects(update({ updates: [done(2)] }), /no verifier has approved it/);
    assert.deepEqual(asked[2]!.options, ["Verify it first", "Close it without approval"]);
    assert.match(readFileSync(path, "utf8"), /- \[[^x]\] T2/);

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
    await closeFirst(update);
    await assert.rejects(update({ updates: [{ step: 2, status: "completed", evidence: "x" }] }), /no verifier has approved it/);
    assert.match(asked[2]!.title, /the verifier found problems/);
});

test("once verified, or with no risk, it closes without asking", async (t) => {
    const { start, update, asked, entries } = prepare(t, [second, second]);
    await start();
    entries.push({
        type: "message",
        message: { role: "toolResult", toolName: "qode_subagent", details: { runs: [{ agent: "verifier", status: "done", verdict: "verified" }] } },
    });
    await closeFirst(update);
    await update({ updates: [{ step: 2, status: "completed", evidence: "x" }] });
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
