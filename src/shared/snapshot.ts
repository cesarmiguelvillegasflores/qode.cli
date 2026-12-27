import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { git } from "./git.ts";
import type { Run } from "./git.ts";

// The files of a worktree as they were at some moment, to compare with later: the changes view
// compares with them, and the workflow saves one when a large task starts.

// Refs of each worktree: nothing pushes them and git does not collect what they hold.
export const TASK_MARK = "refs/worktree/qode/task";
export const REVIEWED_MARK = "refs/worktree/qode/reviewed";

const WAITING = 30_000;

/**
 * The files as they are now, untracked ones too and ignored ones not, as a git tree. It is made
 * with a copy of the index: the user's is not touched. undefined if git fails.
 */
export async function snapshot(run: Run, root: string): Promise<string | undefined> {
    const index = (await git(run, root, ["rev-parse", "--git-path", "index"]))?.trim();
    if (!index) {
        return undefined;
    }
    const folder = await mkdtemp(join(tmpdir(), "qode-index-"));
    try {
        const own = join(folder, "index");
        const original = resolve(root, index);
        // There is none before the first `git add`. With its times: git trusts what it knows of
        // a file only if the index is newer.
        await stat(original)
            .then(async ({ atime, mtime }) => {
                await copyFile(original, own);
                await utimes(own, atime, mtime);
            })
            .catch(() => {});
        const env = { ...process.env, GIT_INDEX_FILE: own };
        const onCopy = (args: string[]) =>
            new Promise<string | undefined>((done) => {
                execFile("git", ["-c", "core.fsmonitor=false", ...args], { cwd: root, env, timeout: WAITING }, (error, output) =>
                    done(error ? undefined : output.trim()),
                );
            });
        return (await onCopy(["add", "--all"])) === undefined ? undefined : await onCopy(["write-tree"]);
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

export async function saveMark(run: Run, root: string, mark: string) {
    const tree = await snapshot(run, root);
    return tree !== undefined && (await git(run, root, ["update-ref", mark, tree])) !== undefined;
}

export async function readMark(run: Run, root: string, mark: string) {
    return (await git(run, root, ["rev-parse", "--verify", "--quiet", `${mark}^{tree}`]))?.trim() || undefined;
}
