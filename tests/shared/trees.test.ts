import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readTrees, readWorktrees } from "../../src/shared/changes.ts";
import type { Run } from "../../src/shared/git.ts";

const execute: Run = (command, args, { cwd }) =>
    new Promise((resolveIt) => {
        execFile(command, args, { cwd }, (error, stdout) => resolveIt({ code: error ? 1 : 0, stdout }));
    });

test("reads each worktree with its branch, its folder and its changes, the one here first", async (t) => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const git = (folder: string, ...args: string[]) =>
        execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", ...args], { cwd: folder, stdio: "pipe" });
    const main = join(dir, "recipes");
    mkdirSync(join(main, "sub"), { recursive: true });
    git(main, "init", "-q", "-b", "main");
    writeFileSync(join(main, "a.txt"), "a\n");
    git(main, "add", ".");
    git(main, "commit", "-qm", "x");
    git(main, "worktree", "add", "-q", "-b", "fea/one", "../recipes one");
    git(main, "worktree", "add", "-q", "--detach", "../spare");
    git(main, "worktree", "add", "-q", "-b", "lost", "../gone");
    rmSync(join(dir, "gone"), { recursive: true });
    writeFileSync(join(dir, "recipes one", "new.txt"), "1\n2\n");

    const see = async (folder: string) =>
        (await readTrees(execute, folder))!.map(({ name, branch, changes }) => [
            name, branch, changes.files.map(({ path }) => path),
        ]);
    const commit = git(main, "rev-parse", "HEAD").toString().slice(0, 7);
    // From an inner folder too.
    assert.deepEqual(await see(join(main, "sub")), [
        ["recipes", "main", []],
        ["recipes one", "fea/one", ["new.txt"]],
        ["spare", commit, []],
    ]);
    assert.deepEqual((await see(join(dir, "recipes one")))[0], ["recipes one", "fea/one", ["new.txt"]]);
    assert.equal(await readTrees(execute, dir), undefined);
});

test("without the repositories with no files nor those that are gone", () => {
    const output = [
        ["worktree /r/x.git", "bare"],
        ["worktree /r/a", "HEAD 1234567890", "branch refs/heads/a"],
        ["worktree /r/b", "HEAD 1234567890", "detached", "prunable gitdir file points to non-existent location"],
    ].map((lines) => `${lines.join("\0")}\0\0`).join("");
    assert.deepEqual(readWorktrees(output), [{ path: "/r/a", branch: "a" }]);
    assert.deepEqual(readWorktrees(""), []);
});
