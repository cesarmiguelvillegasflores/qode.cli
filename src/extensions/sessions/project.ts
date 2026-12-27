import { basename } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { SessionInfo } from "@earendil-works/pi-coding-agent";
import type { Run } from "../../shared/git.ts";
import { listCopies, sameFolderIn, topOf } from "../../shared/worktrees.ts";

// A saved session and, if it is of another working copy, the branch of that one.
export type Saved = SessionInfo & { branch?: string };

// pi saves sessions by folder, so those of the project are also the ones of its other working
// copies: from newest to oldest. `custom` is the sessions folder, if it is not pi's default.
export async function listProject(run: Run, cwd: string, custom: string | undefined): Promise<Saved[]> {
    const [own, root, copies] = await Promise.all([SessionManager.list(cwd, custom), topOf(run, cwd), listCopies(run, cwd)]);
    const others = root === undefined ? [] : copies.filter(({ path }) => path !== root);
    const theirs = await Promise.all(
        others.map(async ({ path, branch }): Promise<Saved[]> => {
            const found = await SessionManager.list(sameFolderIn(root!, cwd, path), custom);
            return found.map((session) => ({ ...session, branch: branch ?? basename(path) }));
        }),
    );
    return [...own, ...theirs.flat()].sort((a, b) => b.modified.getTime() - a.modified.getTime());
}
