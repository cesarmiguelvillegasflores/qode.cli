import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { escapeLine } from "../../shared/text.ts";
import { CAUTIOUS } from "../../shared/worktrees.ts";
import { readText, writeText } from "./documents.ts";
import type { Repository } from "./worktree.ts";

// The git of bringing a finished task's branch into another, and of removing its worktree. Only
// what the user chooses (`finish.ts`); nothing is ever pushed.

// Merging and removing go through many files, and run the repository's hooks.
const LONG = 120_000;
// Ignored folders that are made again by installing or building.
const REBUILT = /(^|\/)(node_modules|\.venv|venv|__pycache__|\.next|target|dist|build)\/|\.pyc$|\.DS_Store$/;

export async function listBranches(run: Run, folder: string) {
    const output = await git(run, folder, [...CAUTIOUS, "for-each-ref", "--format=%(refname:short)", "refs/heads"]);
    return (output ?? "").split("\n").filter(Boolean);
}

// Where a task goes unless the user says otherwise.
export function defaultTarget(branches: readonly string[], base: string | undefined, source: string) {
    return ["dev", base, "main", "master"].find((name) => name !== undefined && name !== source && branches.includes(name));
}

// Files named in a question; the rest are counted.
const SHOWN = 10;

export const listFiles = (files: readonly string[]) =>
    [...files.slice(0, SHOWN).map((file) => `  ${escapeLine(file)}`), ...(files.length > SHOWN ? [`  … +${files.length - SHOWN}`] : [])].join("\n");

const entries = (output: string) => output.split("\0").filter((entry) => /^.. /.test(entry));

// The files with changes not committed, also the new ones.
export async function uncommitted(run: Run, folder: string) {
    const output = await git(run, folder, [...CAUTIOUS, "status", "--porcelain", "-z", "--untracked-files=all"], LONG);
    if (output === undefined) {
        throw new Error("git status failed.");
    }
    return entries(output).map((entry) => entry.slice(3));
}

// What removing the worktree loses although git does not complain: ignored files, like `.env`.
export async function ignoredFiles(run: Run, folder: string) {
    const output = await git(run, folder, [...CAUTIOUS, "status", "--porcelain", "-z", "--ignored"], LONG);
    return entries(output ?? "")
        .filter((entry) => entry.startsWith("!! "))
        .map((entry) => entry.slice(3))
        .filter((path) => !REBUILT.test(path) && !path.startsWith("odd/"));
}

export async function commitAll(run: Run, folder: string, message: string) {
    return (
        (await git(run, folder, ["add", "--all"], LONG)) !== undefined &&
        (await git(run, folder, ["commit", "--quiet", "-m", message], LONG)) !== undefined
    );
}

export type Merged = { kind: "merged" | "conflict" | "failed" } | { kind: "dirty"; folder: string };

// With a merge commit, so that the whole task can be reverted at once. A merge that does not
// finish is taken back.
async function mergeIn(run: Run, folder: string, source: string): Promise<Merged> {
    if ((await git(run, folder, ["merge", "--no-ff", "--no-edit", source], LONG)) !== undefined) {
        return { kind: "merged" };
    }
    const unmerged = await git(run, folder, [...CAUTIOUS, "diff", "--name-only", "--diff-filter=U"]);
    await git(run, folder, ["merge", "--abort"], LONG);
    return { kind: unmerged?.trim() ? "conflict" : "failed" };
}

// In the working copy where `target` is, if it has nothing uncommitted; if none has it, in one
// made for the occasion, so that no folder of the user's changes branch.
export async function merge(run: Run, repository: Repository, source: string, target: string): Promise<Merged> {
    const open = repository.copies.find(({ branch }) => branch === target);
    if (open) {
        const changed = await git(run, open.path, [...CAUTIOUS, "status", "--porcelain", "--untracked-files=no"], LONG);
        if (changed === undefined) {
            return { kind: "failed" };
        }
        return changed.trim() ? { kind: "dirty", folder: open.path } : mergeIn(run, open.path, source);
    }
    const temporary = mkdtempSync(join(tmpdir(), "qode-merge-"));
    try {
        const added = await git(run, repository.main, ["worktree", "add", temporary, target], LONG);
        return added === undefined ? { kind: "failed" } : await mergeIn(run, temporary, source);
    } finally {
        await git(run, repository.main, ["worktree", "remove", "--force", temporary], LONG);
        rmSync(temporary, { recursive: true, force: true });
    }
}

// The document may be ignored or not committed: it goes to the folder that stays.
export function keepDocument(worktree: string, destination: string, name: string) {
    const text = readText(worktree, name);
    if (text !== undefined && readText(destination, name) !== text) {
        writeText(destination, name, text);
    }
}

// Only if its branch is already in `into`. Without force: git refuses with anything uncommitted.
export async function removeWorktree(
    run: Run,
    { main, worktree, branch, into }: { main: string; worktree: string; branch: string; into: string },
) {
    return (
        (await git(run, main, [...CAUTIOUS, "merge-base", "--is-ancestor", branch, into])) !== undefined &&
        (await git(run, main, ["worktree", "remove", worktree], LONG)) !== undefined &&
        (await git(run, main, ["branch", "-D", branch])) !== undefined
    );
}
