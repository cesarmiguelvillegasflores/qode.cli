import { lstatSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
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
export const LONG = 120_000;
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

export type Merged =
    | { kind: "merged" | "conflict" | "failed" }
    // Uncommitted changes where the target is open.
    | { kind: "dirty"; folder: string; files: string[] }
    // Files that are not in git, there, where the branch brings its own: with the same content
    // or with another.
    | { kind: "untracked"; folder: string; same: string[]; different: string[] };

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

const names = (output: string | undefined) => (output ?? "").split("\0").filter(Boolean);

// The files not in git, in `folder`, that the merge would write over: git refuses to.
async function inTheWay(run: Run, folder: string, source: string) {
    const [others, added] = await Promise.all([
        git(run, folder, [...CAUTIOUS, "ls-files", "--others", "--exclude-standard", "--full-name", "-z"], LONG),
        git(run, folder, [...CAUTIOUS, "diff", "--name-only", "--no-renames", "--diff-filter=A", "-z", "HEAD", source], LONG),
    ]);
    const incoming = new Set(names(added));
    const same: string[] = [];
    const different: string[] = [];
    for (const file of names(others).filter((name) => incoming.has(name))) {
        const [mine, theirs] = await Promise.all([
            // A link would be compared by what it points to, which is not what git keeps.
            lstatSync(join(folder, file)).isFile() ? git(run, folder, [...CAUTIOUS, "hash-object", "--", file]) : undefined,
            git(run, folder, [...CAUTIOUS, "rev-parse", `${source}:${file}`]),
        ]);
        (mine !== undefined && mine === theirs ? same : different).push(file);
    }
    return { same, different };
}

// The merge brings those back; if it does not finish, they are put back as they were.
async function mergeOver(run: Run, folder: string, source: string, same: readonly string[]) {
    const kept = same.map((file) => {
        const path = join(folder, file);
        return { path, content: readFileSync(path), mode: lstatSync(path).mode };
    });
    kept.forEach(({ path }) => unlinkSync(path));
    let result: Merged = { kind: "failed" };
    try {
        result = await mergeIn(run, folder, source);
    } finally {
        if (result.kind !== "merged") {
            kept.forEach(({ path, content, mode }) => writeFileSync(path, content, { mode }));
        }
    }
    return result;
}

// In the working copy where `target` is, if it has nothing uncommitted; if none has it, in one
// made for the occasion, so that no folder of the user's changes branch. With `replace`, the
// files in the way that are the same as the branch's are not a reason to stop.
export async function merge(run: Run, repository: Repository, source: string, target: string, replace = false): Promise<Merged> {
    const open = repository.copies.find(({ branch }) => branch === target);
    if (open) {
        const folder = open.path;
        const changed = await git(run, folder, [...CAUTIOUS, "status", "--porcelain", "-z", "--untracked-files=no"], LONG);
        if (changed === undefined) {
            return { kind: "failed" };
        }
        const files = entries(changed).map((entry) => entry.slice(3));
        if (files.length > 0) {
            return { kind: "dirty", folder, files };
        }
        const { same, different } = await inTheWay(run, folder, source);
        if (different.length > 0 || (same.length > 0 && !replace)) {
            return { kind: "untracked", folder, same, different };
        }
        return mergeOver(run, folder, source, same);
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
