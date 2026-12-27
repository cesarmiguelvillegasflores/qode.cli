import { lstat, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { git, readBranch } from "./git.ts";
import type { Run } from "./git.ts";
import { snapshot } from "./snapshot.ts";

// What git has uncommitted: read by the status panel and the changes view (/qode:changes).

export type ChangeKind = "modified" | "added" | "deleted" | "renamed";

export interface File {
    // From the repository's root.
    path: string;
    // The previous one, if it was renamed.
    before?: string;
    kind: ChangeKind;
    more: number;
    less: number;
    // No lines to count or show: binary, too large or a folder.
    opaque?: boolean;
    // Git does not know it yet, so it has no diff.
    untracked?: boolean;
}

export interface Changes {
    root: string;
    // The commit compared with, or the empty tree if there is none yet.
    base: string;
    // Compared with a saved tree instead: that of the files now, as `base` is not a commit.
    to?: string;
    files: File[];
    // Left out of the comparison.
    left?: boolean;
}

// What a worktree is compared with: that tree, its last commit if undefined, or nothing, and it
// is left out, if null.
export type Since = (root: string) => Promise<string | null | undefined>;

// A working copy of the repository (git worktree): the main one is just one more.
export interface Tree {
    // That of its folder.
    name: string;
    // Or the commit, if it is on none.
    branch: string | undefined;
    changes: Changes;
}

// More than the other reads: in a large repository, git looks at every file.
const WAITING = 10_000;
// New files are read whole to count their lines.
const MAX_SIZE = 1024 * 1024;
const COUNTED_NEW = 200;
const AT_ONCE = 16;

// Without locking the index, which the agent may be using, or running the programs the
// repository has configured.
const CAUTIOUS = ["--no-optional-locks", "--literal-pathspecs", "-c", "core.fsmonitor=false"];
const DIFF = [...CAUTIOUS, "diff", "--no-ext-diff", "--no-textconv", "--no-color", "--ignore-submodules=dirty", "-M"];

// undefined if the folder is not in a repository or git does not respond.
export async function readChanges(execute: Run, folder: string, since?: Since): Promise<Changes | undefined> {
    const root = (await git(execute, folder, ["rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/, "");
    if (!root) {
        return undefined;
    }
    const from = await since?.(root);
    if (from === null) {
        return { root, base: "", files: [], left: true };
    }
    if (from !== undefined) {
        return readSince(execute, root, from);
    }
    const base =
        (await git(execute, root, ["rev-parse", "--verify", "--quiet", "HEAD"])) ??
        (await git(execute, root, ["hash-object", "-t", "tree", "--stdin"]));
    if (!base) {
        return undefined;
    }
    const [followed, freshItems] = await Promise.all([
        git(execute, root, [...DIFF, "--raw", "--numstat", "-z", base.trim(), "--"], WAITING),
        git(execute, root, [...CAUTIOUS, "ls-files", "--others", "--exclude-standard", "-z"], WAITING),
    ]);
    if (followed === undefined || freshItems === undefined) {
        return undefined;
    }
    const untracked = await countNew(root, freshItems.split("\0").filter(Boolean));
    const files = [...readDiff(followed), ...untracked].sort((a, b) => (a.path < b.path ? -1 : 1));
    return { root, base: base.trim(), files };
}

// Between two trees, so that new files are in it whether git follows them or not.
async function readSince(execute: Run, root: string, base: string): Promise<Changes | undefined> {
    const to = await snapshot(execute, root);
    const output = to && (await git(execute, root, [...DIFF, "--raw", "--numstat", "-z", base, to, "--"], WAITING));
    if (!to || output === undefined) {
        return undefined;
    }
    return { root, base, to, files: readDiff(output).sort((a, b) => (a.path < b.path ? -1 : 1)) };
}

/** Those of all the repository's working copies, that folder's first. */
export async function readTrees(execute: Run, folder: string, since?: Since): Promise<Tree[] | undefined> {
    const [current, branch, output] = await Promise.all([
        readChanges(execute, folder, since),
        readBranch(execute, folder),
        git(execute, folder, [...CAUTIOUS, "worktree", "list", "--porcelain", "-z"]),
    ]);
    if (!current) {
        return undefined;
    }
    const list = readWorktrees(output ?? "");
    const theirOne = list.find(({ path }) => path === current.root)?.branch ?? branch;
    const others = await Promise.all(
        list
            .filter(({ path }) => path !== current.root)
            .map(async ({ path, branch }): Promise<Tree | undefined> => {
                const changes = await readChanges(execute, path, since);
                return changes && { name: basename(path), branch, changes };
            }),
    );
    return [
        { name: basename(current.root), branch: theirOne, changes: current },
        ...others.filter((tree) => tree !== undefined),
    ].filter(({ changes }) => !changes.left);
}

// The output of `git worktree list --porcelain -z`: each one's data, and an empty one after.
// Without those with no files or whose folder is gone.
export function readWorktrees(output: string) {
    return output.split("\0\0").flatMap((block) => {
        const data = new Map(
            block.split("\0").map((line) => {
                const space = line.indexOf(" ");
                return space < 0 ? [line, ""] : [line.slice(0, space), line.slice(space + 1)];
            }),
        );
        const path = data.get("worktree");
        if (!path || data.has("bare") || data.has("prunable")) {
            return [];
        }
        return [{ path, branch: data.get("branch")?.replace(/^refs\/heads\//, "") ?? data.get("HEAD")?.slice(0, 7) }];
    });
}

export function addUp(files: readonly File[]) {
    return files.reduce(
        (total, { more, less }) => ({ more: total.more + more, less: total.less + less }),
        { more: 0, less: 0 },
    );
}

const KINDS: Record<string, ChangeKind> = { A: "added", D: "deleted", R: "renamed" };

// The output of `git diff --raw --numstat -z`: first what happened to each file and then its
// lines. With -z the paths go as they are, without quotes.
export function readDiff(output: string): File[] {
    const chunks = output.split("\0");
    const files = new Map<string, File>();
    for (let i = 0; i < chunks.length; ) {
        const chunk = chunks[i++]!;
        if (chunk.startsWith(":")) {
            const letter = chunk.split(" ").at(-1)![0]!;
            const double = letter === "R" || letter === "C";
            const before = double ? chunks[i++]! : undefined;
            const path = chunks[i++]!;
            files.set(path, {
                path,
                kind: KINDS[letter] ?? "modified",
                more: 0,
                less: 0,
                ...(before !== undefined && { before }),
            });
            continue;
        }
        const lines = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(chunk);
        if (!lines) {
            continue;
        }
        const [, more, less, writtenOne] = lines;
        // For renames, the old and the new path go apart.
        const path = writtenOne || chunks[(i += 2) - 1]!;
        const file = files.get(path);
        if (file && more === "-") {
            file.opaque = true;
        } else if (file) {
            file.more = Number(more);
            file.less = Number(less);
        }
    }
    return [...files.values()];
}

async function countNew(root: string, paths: string[]): Promise<File[]> {
    const files: File[] = paths.map((path) => ({
        path,
        kind: "added",
        more: 0,
        less: 0,
        untracked: true,
    }));
    const count = async (file: File) => {
        const text = await readText(join(root, file.path));
        if (text === undefined) {
            file.opaque = true;
        } else {
            file.more = linesOf(text).length;
        }
    };
    files.slice(COUNTED_NEW).forEach((file) => (file.opaque = true));
    for (let i = 0; i < Math.min(files.length, COUNTED_NEW); i += AT_ONCE) {
        await Promise.all(files.slice(i, Math.min(i + AT_ONCE, COUNTED_NEW)).map(count));
    }
    return files;
}

// undefined if it is not a regular file (reading a pipe would never end), is too large or is
// binary, which git recognizes alike: by a null byte.
async function readText(path: string): Promise<string | undefined> {
    try {
        const data = await lstat(path);
        if (!data.isFile() || data.size > MAX_SIZE) {
            return undefined;
        }
        const content = await readFile(path);
        return content.subarray(0, 8000).includes(0) ? undefined : content.toString("utf8");
    } catch {
        // It was deleted meanwhile or cannot be read.
        return undefined;
    }
}

function linesOf(text: string) {
    const lines = text.split("\n");
    if (lines.at(-1) === "") {
        lines.pop();
    }
    return lines;
}

// With more lines, only the changes and what surrounds them are shown.
const WHOLE_LINES = 20_000;

/** The whole file with its changes, as a diff, or only its chunks if it is very long. */
export async function readWhole(execute: Run, changes: Changes, file: File) {
    const whole = await readDiffOf(execute, changes, file, WHOLE_LINES);
    return whole && whole.length > WHOLE_LINES ? readDiffOf(execute, changes, file) : whole;
}

// A file's diff, as git writes it and without its header, with `around` unchanged lines next to
// the changed ones. undefined if it cannot be shown.
export async function readDiffOf(
    execute: Run,
    { root, base, to }: Changes,
    { path, before, opaque, untracked }: File,
    around = 3,
): Promise<string[] | undefined> {
    if (opaque) {
        return undefined;
    }
    if (untracked) {
        const text = await readText(join(root, path));
        if (text === undefined) {
            return undefined;
        }
        const lines = linesOf(text);
        return lines.length === 0 ? [] : [`@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`)];
    }
    const paths = before === undefined ? [path] : [before, path];
    const output = await git(execute, root, [...DIFF, `-U${around}`, base, ...(to === undefined ? [] : [to]), "--", ...paths], WAITING);
    if (output === undefined) {
        return undefined;
    }
    const lines = linesOf(output);
    const first = lines.findIndex((line) => line.startsWith("@@"));
    // Without any chunk only the name or the permissions changed.
    return first < 0 ? [] : lines.slice(first);
}
