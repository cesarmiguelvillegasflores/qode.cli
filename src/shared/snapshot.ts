import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { git, readBranch, storeEnvironment } from "./git.ts";
import type { ObjectStore, Run } from "./git.ts";

// The files of a worktree as they were at some moment, to compare with later, kept as git trees.
// They are made with an index of their own and stored apart, in `qode/` inside the repository's
// git folder: the user's index, objects and refs are not touched, so nothing can push them, a
// secret in an untracked file included.

const WAITING = 30_000;

export interface Store extends ObjectStore {
    // Where qode keeps the marks and its objects.
    folder: string;
}

// Where a branch's review starts and what was seen of it, as trees.
export interface Marks {
    task?: string;
    reviewed?: string;
}

export async function storeOf(run: Run, root: string): Promise<Store | undefined> {
    const common = (await git(run, root, ["rev-parse", "--git-common-dir"]))?.replace(/\r?\n$/, "");
    if (!common) {
        return undefined;
    }
    const folder = join(resolve(root, common), "qode");
    return { folder, objects: join(folder, "objects"), shared: join(resolve(root, common), "objects") };
}

// The branch of a worktree or, on none, the worktree itself, written one way: git and Node do
// not use the same separators on Windows.
export async function nameOf(run: Run, root: string) {
    return (await readBranch(run, root)) ?? `@${resolve(root)}`;
}

// One file per branch, so that worktrees do not write over each other.
const marksFile = ({ folder }: Store, branch: string) => join(folder, "marks", `${createHash("sha1").update(branch).digest("hex")}.json`);

export async function readMarks(store: Store, branch: string): Promise<Marks> {
    try {
        const { task, reviewed } = JSON.parse(await readFile(marksFile(store, branch), "utf8")) as Marks;
        return { ...(typeof task === "string" && { task }), ...(typeof reviewed === "string" && { reviewed }) };
    } catch {
        return {};
    }
}

export async function writeMarks(store: Store, branch: string, marks: Marks) {
    const path = marksFile(store, branch);
    try {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(`${path}.new`, JSON.stringify({ branch, ...marks }));
        await rename(`${path}.new`, path);
        return true;
    } catch {
        return false;
    }
}

export function forgetMarks(store: Store, branch: string) {
    return rm(marksFile(store, branch), { force: true });
}

// Runs `work` with git on an index apart, in a folder that is deleted afterwards.
async function withIndex<T>(
    store: Store,
    root: string,
    work: (index: string, onIt: (args: string[]) => Promise<string | undefined>) => Promise<T>,
) {
    const folder = await mkdtemp(join(tmpdir(), "qode-index-"));
    try {
        await mkdir(store.objects, { recursive: true });
        const index = join(folder, "index");
        const env = { ...process.env, ...storeEnvironment(store), GIT_INDEX_FILE: index };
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
export async function snapshot(run: Run, store: Store, root: string): Promise<string | undefined> {
    const real = (await git(run, root, ["rev-parse", "--git-path", "index"]))?.trim();
    if (!real) {
        return undefined;
    }
    return withIndex(store, root, async (index, onIt) => {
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
export function withFiles(store: Store, root: string, tree: string, source: string, paths: readonly string[]) {
    return withIndex(store, root, async (_index, onIt) => {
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
export async function headTree(run: Run, store: Store, root: string) {
    const head = (await git(run, root, ["rev-parse", "--verify", "--quiet", "HEAD^{tree}"]))?.trim();
    return head || withIndex(store, root, async (_index, onIt) => onIt(["write-tree"]));
}
