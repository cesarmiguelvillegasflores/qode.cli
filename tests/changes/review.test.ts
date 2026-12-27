import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { readDiffOf } from "../../src/shared/changes.ts";
import { processRun } from "../../src/shared/git.ts";
import { carryReview, markAll, markFile, pendingFiles, readReview, startReview } from "../../src/shared/review.ts";

function prepare(t: TestContext) {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), "qode-review-")));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const run = (cwd: string, ...args: string[]) => String(execFileSync("git", args, { cwd }));
    const git = (...args: string[]) => run(folder, ...args);
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    const write = (name: string, content: string, at = folder) => writeFileSync(join(at, name), content);
    const commit = (at = folder) => {
        run(at, "add", "--all");
        run(at, "commit", "-qm", "c");
    };
    write("app.js", "one\n");
    write("old.js", "was here\n");
    commit();
    const trees = async () => (await readReview(processRun, folder))!;
    // "pending app.js", "reviewed new.js"...
    const list = async () =>
        (await trees()).flatMap(({ section, changes }) => changes.files.map(({ path }) => `${section} ${path}`));
    const mark = async (path: string, seen = true) => {
        const tree = (await trees()).find(({ section, changes }) => section === (seen ? "pending" : "reviewed") && changes.files.some((f) => f.path === path))!;
        assert.ok(await markFile(processRun, tree.changes, tree.changes.files.find((f) => f.path === path)!, seen));
    };
    const added = async (path: string) => {
        const { changes } = (await trees()).find(({ changes }) => changes.files.some((f) => f.path === path))!;
        const lines = (await readDiffOf(processRun, changes, changes.files.find((f) => f.path === path)!))!;
        return lines.filter((line) => line.startsWith("+"));
    };
    return { folder, git, run, write, commit, trees, list, mark, added };
}

test("without a large task, what is to review is what is uncommitted", async (t) => {
    const { write, commit, list } = prepare(t);
    write("app.js", "one\ntwo\n");
    assert.deepEqual(await list(), ["pending app.js"]);
    commit();
    assert.deepEqual(await list(), []);
});

test("a task's changes stay to be reviewed one by one, committed or not", async (t) => {
    const { folder, git, write, commit, list, mark, added } = prepare(t);
    await startReview(processRun, folder);
    write("app.js", "one\ntwo\n");
    write("new.js", "new\n");
    rmSync(join(folder, "old.js"));
    commit();
    assert.deepEqual(await list(), ["pending app.js", "pending new.js", "pending old.js"]);

    await mark("app.js");
    await mark("old.js");
    assert.deepEqual(await list(), ["pending new.js", "reviewed app.js", "reviewed old.js"]);
    assert.deepEqual(await added("app.js"), ["+two"]);

    // Changed again, it goes back up with only the new lines.
    write("app.js", "one\ntwo\nthree\n");
    assert.deepEqual(await list(), ["pending app.js", "pending new.js", "reviewed old.js"]);
    assert.deepEqual(await added("app.js"), ["+three"]);
    // The index of the user is as it was.
    assert.equal(git("diff", "--cached", "--name-only"), "");
});

test("a reviewed file can be taken back, and all can be marked at once", async (t) => {
    const { folder, write, commit, trees, list, mark } = prepare(t);
    await startReview(processRun, folder);
    write("app.js", "changed\n");
    write("new.js", "new\n");
    await mark("app.js");
    await mark("app.js", false);
    assert.deepEqual(await list(), ["pending app.js", "pending new.js"]);
    assert.ok(await markAll(processRun, await trees()));
    assert.deepEqual(await list(), ["reviewed app.js", "reviewed new.js"]);
    commit();
    assert.deepEqual(await list(), ["reviewed app.js", "reviewed new.js"]);
});

test("another task adds to what was left to review, and starts the list anew if nothing was", async (t) => {
    const { folder, write, commit, trees, list, mark } = prepare(t);
    await startReview(processRun, folder);
    write("app.js", "first task\n");
    write("new.js", "first task\n");
    commit();
    await mark("new.js");

    await startReview(processRun, folder);
    write("second.js", "second task\n");
    commit();
    assert.deepEqual(await list(), ["pending app.js", "pending second.js", "reviewed new.js"]);

    await markAll(processRun, await trees());
    await startReview(processRun, folder);
    write("third.js", "third task\n");
    assert.deepEqual(await list(), ["pending third.js"]);
});

test("what was reviewed on a branch is not to be reviewed again where it is merged", async (t) => {
    const { folder, git, run, write, commit, list, mark } = prepare(t);
    await startReview(processRun, folder);
    const other = `${folder}-other`;
    t.after(() => rmSync(other, { recursive: true, force: true }));
    git("worktree", "add", "-q", "-b", "feat/x", other);
    await startReview(processRun, other);
    write("seen.js", "seen\n", other);
    write("unseen.js", "unseen\n", other);
    commit(other);
    await mark("seen.js");
    assert.deepEqual((await pendingFiles(processRun, other)).map((f) => f.path), ["unseen.js"]);

    run(folder, "merge", "-q", "--no-ff", "--no-edit", "feat/x");
    await carryReview(processRun, other, "main");
    assert.deepEqual((await pendingFiles(processRun, folder)).map((f) => f.path), ["unseen.js"]);
});

test("merging never marks what one of the sides had not seen", async (t) => {
    const { folder, git, run, write, commit, mark } = prepare(t);
    await startReview(processRun, folder);
    const other = `${folder}-other`;
    t.after(() => rmSync(other, { recursive: true, force: true }));
    git("worktree", "add", "-q", "-b", "feat/x", other);
    await startReview(processRun, other);
    // Here it has a change still to be seen, in a file the branch also changes.
    write("app.js", "one\nhere\n");
    commit();
    write("app.js", "there\none\n", other);
    commit(other);
    write("seen.js", "seen\n", other);
    commit(other);
    const tree = (await readReview(processRun, other))!.find(({ section }) => section === "pending")!;
    for (const file of tree.changes.files) {
        await markFile(processRun, tree.changes, file, true);
    }
    const pending = async () => (await pendingFiles(processRun, folder)).map((f) => f.path);

    run(folder, "merge", "-q", "--no-ff", "--no-edit", "feat/x");
    await carryReview(processRun, other, "main");
    assert.deepEqual(await pending(), ["app.js"]);

    // With nothing left to merge, a later commit is not taken as merged.
    await mark("app.js");
    write("later.js", "later\n");
    commit();
    run(folder, "merge", "-q", "--no-ff", "--no-edit", "feat/x");
    await carryReview(processRun, other, "main");
    assert.deepEqual(await pending(), ["later.js"]);
});

test("nothing of the review can be pushed: no refs and no objects of the repository", async (t) => {
    const { folder, git, write, list, mark } = prepare(t);
    await startReview(processRun, folder);
    write(".env", "TOKEN=abc\n");
    assert.deepEqual(await list(), ["pending .env"]);
    await mark(".env");
    assert.deepEqual(await list(), ["reviewed .env"]);
    assert.equal(git("for-each-ref", "--format=%(refname)"), "refs/heads/main\n");
    const blob = git("hash-object", ".env").trim();
    assert.throws(() => git("cat-file", "-e", blob));
});

test("each branch has its own list", async (t) => {
    const { folder, git, write, commit, list } = prepare(t);
    git("branch", "other");
    await startReview(processRun, folder);
    write("app.js", "on main\n");
    commit();
    git("switch", "-q", "other");
    assert.deepEqual(await list(), []);
    write("draft.js", "draft\n");
    assert.deepEqual(await list(), ["pending draft.js"]);
    rmSync(join(folder, "draft.js"));
    git("switch", "-q", "main");
    assert.deepEqual(await list(), ["pending app.js"]);
});

test("what was not seen on a branch is listed where it is merged, even without a list there", async (t) => {
    const { folder, git, run, write, commit } = prepare(t);
    const other = `${folder}-other`;
    t.after(() => rmSync(other, { recursive: true, force: true }));
    git("worktree", "add", "-q", "-b", "feat/x", other);
    await startReview(processRun, other, true);
    write("unseen.js", "unseen\n", other);
    commit(other);
    run(folder, "merge", "-q", "--no-ff", "--no-edit", "feat/x");
    await carryReview(processRun, other, "main");
    assert.deepEqual((await pendingFiles(processRun, folder)).map((f) => f.path), ["unseen.js"]);
});
