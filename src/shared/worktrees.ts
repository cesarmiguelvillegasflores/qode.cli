import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { git } from "./git.ts";
import type { Run } from "./git.ts";

// Git's working copies of a project, which several extensions read.

// Reading must not run anything the repository configures.
export const CAUTIOUS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null"];

export interface Copy {
    path: string;
    branch?: string;
}

// The main one first; none without git.
export async function listCopies(run: Run, folder: string): Promise<Copy[]> {
    const output = await git(run, folder, [...CAUTIOUS, "worktree", "list", "--porcelain", "-z"]);
    const copies: Copy[] = [];
    for (const block of (output ?? "").split("\0\0")) {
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

// The root of the working copy the folder is in, or undefined without git.
export async function topOf(run: Run, folder: string) {
    const root = (await git(run, folder, [...CAUTIOUS, "rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/, "");
    return root ? realpathSync(root) : undefined;
}

// Where qode puts the worktrees it creates: inside the project, out of git's sight (see
// `createWorktree()`).
export function worktreesFolder(main: string) {
    return join(main, ".qode", "worktrees");
}

// Also where it put them before, next to the project: theirs are still its own.
export function worktreesFolders(main: string) {
    return [worktreesFolder(main), join(dirname(main), `${basename(main)}-worktrees`)];
}

// The same subfolder in another working copy, or its root if it is not there.
export function sameFolderIn(root: string, folder: string, other: string) {
    const inside = join(other, relative(root, realpathSync(folder)));
    return existsSync(inside) && !relative(other, inside).startsWith("..") ? inside : other;
}
