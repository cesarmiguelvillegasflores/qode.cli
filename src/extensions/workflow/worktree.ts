import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { listWorks } from "./documents.ts";
import type { Work } from "./documents.ts";

// Git's working copies: one per large task, next to the project.

// Reading must not run anything the repository configures.
const CAUTIOUS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null"];
// Creating a worktree copies the whole project.
const CREATING = 120_000;

export interface Copy {
    path: string;
    branch?: string;
}

export interface Repository {
    // The root of the working copy the folder is in, and of the main one.
    root: string;
    main: string;
    branch?: string;
    // Whether there is a commit to branch from.
    hasCommits: boolean;
    // Files changed and not committed, which a new worktree does not get.
    uncommitted: number;
    // The main one first.
    copies: Copy[];
}

function readCopies(output: string): Copy[] {
    const copies: Copy[] = [];
    for (const block of output.split("\0\0")) {
        const data = new Map(
            block.split("\0").map((line) => {
                const space = line.indexOf(" ");
                return space < 0 ? [line, ""] : [line.slice(0, space), line.slice(space + 1)];
            }),
        );
        const path = data.get("worktree");
        // A deleted folder that git still lists is left out.
        if (path && existsSync(path)) {
            const branch = data.get("branch")?.replace(/^refs\/heads\//, "");
            copies.push({ path: realpathSync(path), ...(branch && { branch }) });
        }
    }
    return copies;
}

export async function readRepository(run: Run, folder: string): Promise<Repository | undefined> {
    const read = (...args: string[]) => git(run, folder, [...CAUTIOUS, ...args]);
    const root = (await read("rev-parse", "--show-toplevel"))?.replace(/\r?\n$/, "");
    if (!root) {
        return undefined;
    }
    const [list, status, head] = await Promise.all([
        read("worktree", "list", "--porcelain", "-z"),
        read("status", "--porcelain", "-z", "--untracked-files=normal"),
        read("rev-parse", "--verify", "--quiet", "HEAD"),
    ]);
    const copies = readCopies(list ?? "");
    const real = realpathSync(root);
    const branch = copies.find(({ path }) => path === real)?.branch;
    return {
        root: real,
        main: copies[0]?.path ?? real,
        ...(branch && { branch }),
        hasCommits: head !== undefined,
        uncommitted: (status ?? "").split("\0").filter((entry) => /^.. /.test(entry)).length,
        copies,
    };
}

// The root of the working copy, or the folder itself without git.
export async function rootOf(run: Run, folder: string) {
    const root = (await git(run, folder, [...CAUTIOUS, "rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/, "");
    return realpathSync(root || folder);
}

export const branchOf = (name: string) => `feat/${name}`;

export function worktreePath(repository: Repository, name: string) {
    return join(dirname(repository.main), `${basename(repository.main)}-worktrees`, name);
}

// Why a worktree for that name cannot be created, or nothing if it can.
export async function taken(run: Run, repository: Repository, name: string) {
    const branch = branchOf(name);
    if (await git(run, repository.root, [...CAUTIOUS, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`])) {
        return `The branch ${branch} already exists: choose another name.`;
    }
    const path = worktreePath(repository, name);
    return existsSync(path) ? `${path} already exists: choose another name.` : undefined;
}

// The new worktree, on a new branch from the current commit. It runs the repository's hooks, like
// any checkout: the user asked for it.
export async function createWorktree(run: Run, repository: Repository, name: string) {
    const path = worktreePath(repository, name);
    const args = ["worktree", "add", "-b", branchOf(name), path, "HEAD"];
    if ((await git(run, repository.root, args, CREATING)) === undefined) {
        throw new Error(`git ${args.join(" ")} failed.`);
    }
    return realpathSync(path);
}

// The same subfolder in another working copy, or its root if it is not there.
export function sameFolderIn(root: string, folder: string, other: string) {
    const inside = join(other, relative(root, realpathSync(folder)));
    return existsSync(inside) && !relative(other, inside).startsWith("..") ? inside : other;
}

// The documents of every working copy, one per name: a committed one is in several, and the one
// that counts is that of its branch or, failing that, of the current copy, then the newest.
export function listAllWorks(repository: Repository | undefined, folder: string): Work[] {
    const copies: Copy[] = repository?.copies.length ? repository.copies : [{ path: repository?.root ?? folder }];
    const current = repository?.root ?? folder;
    const chosen = new Map<string, { work: Work; rank: number }>();
    for (const { path, branch } of copies) {
        for (const work of listWorks(path)) {
            const rank = branch === branchOf(work.name) ? 2 : path === current ? 1 : 0;
            const other = chosen.get(work.name);
            if (!other || rank > other.rank || (rank === other.rank && work.modified > other.work.modified)) {
                chosen.set(work.name, { work, rank });
            }
        }
    }
    return [...chosen.values()].map(({ work }) => work).sort((a, b) => b.modified - a.modified);
}
