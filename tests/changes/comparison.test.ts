import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { comparisonsOf, markReviewed, readCompared } from "../../src/extensions/changes/comparison.ts";
import type { Comparison } from "../../src/extensions/changes/comparison.ts";
import { readDiffOf } from "../../src/shared/changes.ts";
import { processRun } from "../../src/shared/git.ts";
import { TASK_MARK, saveMark } from "../../src/shared/snapshot.ts";

function prepare(t: TestContext) {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), "qode-compare-")));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const git = (...args: string[]) => String(execFileSync("git", args, { cwd: folder }));
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    const write = (name: string, content: string) => writeFileSync(join(folder, name), content);
    const commit = () => {
        git("add", "--all");
        git("commit", "-qm", "c");
    };
    write("app.js", "one\n");
    write("old.js", "was here\n");
    commit();
    const read = async (comparison: Comparison) => (await readCompared(processRun, folder, comparison))![0]?.changes;
    const paths = async (comparison: Comparison) => (await read(comparison))?.files.map(({ path, kind }) => `${path} ${kind}`);
    return { folder, git, write, commit, read, paths };
}

test("a commit empties the uncommitted changes but not those of the task or those to review", async (t) => {
    const { folder, git, write, commit, read, paths } = prepare(t);
    assert.ok(await saveMark(processRun, folder, TASK_MARK));
    write("app.js", "one\ntwo\n");
    write("new.js", "new\n");
    rmSync(join(folder, "old.js"));
    const changed = ["app.js modified", "new.js added", "old.js deleted"];
    // Also before the commit, with a new file git does not follow yet.
    assert.deepEqual(await paths("task"), changed);
    assert.equal(git("status", "--porcelain"), " M app.js\n D old.js\n?? new.js\n");

    commit();
    assert.deepEqual(await paths("uncommitted"), []);
    assert.deepEqual(await paths("task"), changed);
    // Before the first review, all of the task is to review.
    assert.deepEqual(await paths("reviewed"), changed);
    const task = (await read("task"))!;
    assert.deepEqual((await readDiffOf(processRun, task, task.files[0]!))!.slice(1), [" one", "+two"]);
});

test("after a review only what changes from then on is shown, committed or not", async (t) => {
    const { folder, git, write, commit, read, paths } = prepare(t);
    await saveMark(processRun, folder, TASK_MARK);
    write("app.js", "one\ntwo\n");
    write("new.js", "new\n");
    assert.ok(await markReviewed(processRun, folder));
    assert.deepEqual(await paths("reviewed"), []);
    commit();
    assert.deepEqual(await paths("reviewed"), []);

    write("app.js", "one\ntwo\nthree\n");
    assert.deepEqual(await paths("reviewed"), ["app.js modified"]);
    const changes = (await read("reviewed"))!;
    assert.deepEqual((await readDiffOf(processRun, changes, changes.files[0]!))!.slice(1), [" one", " two", "+three"]);
    assert.deepEqual(await paths("task"), ["app.js modified", "new.js added"]);
    // The index of the user is as it was.
    assert.equal(git("diff", "--cached", "--name-only"), "");
});

test("the whole task is offered only where one started, and leaves other worktrees out", async (t) => {
    const { folder, git, write } = prepare(t);
    const uncommitted = () => readCompared(processRun, folder, "uncommitted");
    assert.deepEqual(await comparisonsOf(processRun, (await uncommitted())!), ["uncommitted", "reviewed"]);

    const other = `${folder}-other`;
    t.after(() => rmSync(other, { recursive: true, force: true }));
    git("worktree", "add", "-q", "-b", "feat/x", other);
    await saveMark(processRun, other, TASK_MARK);
    assert.deepEqual(await comparisonsOf(processRun, (await uncommitted())!), ["uncommitted", "reviewed", "task"]);
    write("app.js", "changed\n");
    const task = (await readCompared(processRun, folder, "task"))!;
    assert.deepEqual(task.map(({ branch }) => branch), ["feat/x"]);
});
