import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { git } from "./git.ts";
import type { Run } from "./git.ts";

// The files of a worktree as they were at some moment, to compare with later, kept as git trees.
// They are made with an index of their own: the user's is not touched.

// Refs of each worktree: nothing pushes them and git does not collect what they hold.
export const TASK_MARK = "refs/worktree/qode/task";
export const REVIEWED_MARK = "refs/worktree/qode/reviewed";

const WAITING = 30_000;

// Runs `work` with git on an index apart, in a folder that is deleted afterwards.
async function withIndex<T>(root: string, work: (index: string, onIt: (args: string[]) => Promise<string | undefined>) => Promise<T>) {
    const folder = await mkdtemp(join(tmpdir(), "qode-index-"));
    try {
        const index = join(folder, "index");
        const env = { ...process.env, GIT_INDEX_FILE: index };
        const onIt = (args: string[]) =>
            new Promise<string | undefined>((done) => {
                execFile("git", ["-c", "core.fsmonitor=false", ...args], { cwd: root, env, timeout: WAITING }, (error, output) =>
                    done(error ? undefined : output.trim()),
                );
            });
        return await work(index, onIt);
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

/** The files as they are now, untracked ones too and ignored ones not. undefined if git fails. */
export async function snapshot(run: Run, root: string): Promise<string | undefined> {
    const real = (await git(run, root, ["rev-parse", "--git-path", "index"]))?.trim();
    if (!real) {
        return undefined;
    }
    return withIndex(root, async (index, onIt) => {
        const original = resolve(root, real);
        // There is none before the first `git add`. With its times: git trusts what it knows of
        // a file only if the index is newer.
        await stat(original)
            .then(async ({ atime, mtime }) => {
                await copyFile(original, index);
                await utimes(index, atime, mtime);
            })
            .catch(() => {});
        return (await onIt(["add", "--all"])) === undefined ? undefined : await onIt(["write-tree"]);
    });
}

/** `tree` with those files as they are in `source`, or without them if they are not in it. */
export function withFiles(root: string, tree: string, source: string, paths: readonly string[]) {
    return withIndex(root, async (_index, onIt) => {
        if ((await onIt(["read-tree", tree])) === undefined) {
            return undefined;
        }
        for (const path of paths) {
            const entry = await onIt(["--literal-pathspecs", "ls-tree", source, "--", path]);
            const found = /^(\d+) \w+ ([0-9a-f]+)\t/.exec(entry ?? "");
            const done = found
                ? await onIt(["update-index", "--add", "--cacheinfo", found[1]!, found[2]!, path])
                : await onIt(["update-index", "--force-remove", "--", path]);
            if (entry === undefined || done === undefined) {
                return undefined;
            }
        }
        return onIt(["write-tree"]);
    });
}

/** That of the last commit, or an empty one before the first. */
export async function headTree(run: Run, root: string) {
    const head = (await git(run, root, ["rev-parse", "--verify", "--quiet", "HEAD^{tree}"]))?.trim();
    return head || withIndex(root, async (_index, onIt) => onIt(["write-tree"]));
}

export async function saveMark(run: Run, root: string, mark: string, tree: string) {
    return (await git(run, root, ["update-ref", mark, tree])) !== undefined;
}

export async function readMark(run: Run, root: string, mark: string) {
    return (await git(run, root, ["rev-parse", "--verify", "--quiet", `${mark}^{tree}`]))?.trim() || undefined;
}
