import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { CAUTIOUS, listCopies, worktreesFolder } from "../../shared/worktrees.ts";
import type { Copy } from "../../shared/worktrees.ts";
import { listWorks } from "./documents.ts";
import type { Work } from "./documents.ts";

// Git's working copies: one per large task, inside the project, in `.qode/worktrees/`.

// Creating a worktree copies the whole project.
const CREATING = 120_000;

export interface Repository {
    // The root of the working copy the folder is in, and of the main one.
    root: string;
    main: string;
    branch?: string;
    // Whether there is a commit to branch from.
    hasCommits: boolean;
    // The main one first.
    copies: Copy[];
}

export async function readRepository(run: Run, folder: string): Promise<Repository | undefined> {
    const read = (...args: string[]) => git(run, folder, [...CAUTIOUS, ...args]);
    const root = (await read("rev-parse", "--show-toplevel"))?.replace(/\r?\n$/, "");
    if (!root) {
        return undefined;
    }
    const [copies, head] = await Promise.all([listCopies(run, folder), read("rev-parse", "--verify", "--quiet", "HEAD")]);
    const real = realpathSync(root);
    const branch = copies.find(({ path }) => path === real)?.branch;
    return {
        root: real,
        main: copies[0]?.path ?? real,
        ...(branch && { branch }),
        hasCommits: head !== undefined,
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
    return join(worktreesFolder(repository.main), name);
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

const EXCLUDED = "/.qode/worktrees/";

// In the repository's own exclude file, not in `.gitignore`: nothing of the user's changes, and
// without it the next `git add` would take the worktree as a repository inside the project.
async function excludeWorktrees(run: Run, folder: string) {
    const shared = (await git(run, folder, [...CAUTIOUS, "rev-parse", "--git-common-dir"]))?.replace(/\r?\n$/, "");
    if (!shared) {
        throw new Error("git rev-parse --git-common-dir failed.");
    }
    const file = join(resolve(folder, shared), "info", "exclude");
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (!text.split(/\r?\n/).includes(EXCLUDED)) {
        mkdirSync(dirname(file), { recursive: true });
        appendFileSync(file, `${text === "" || text.endsWith("\n") ? "" : "\n"}${EXCLUDED}\n`);
    }
}

// The new worktree, on a new branch from the current commit. It runs the repository's hooks, like
// any checkout: the user asked for it.
export async function createWorktree(run: Run, repository: Repository, name: string) {
    const path = worktreePath(repository, name);
    const args = ["worktree", "add", "-b", branchOf(name), path, "HEAD"];
    await excludeWorktrees(run, repository.root);
    if ((await git(run, repository.root, args, CREATING)) === undefined) {
        throw new Error(`git ${args.join(" ")} failed.`);
    }
    return realpathSync(path);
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
