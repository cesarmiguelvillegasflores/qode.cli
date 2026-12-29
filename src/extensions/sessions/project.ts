import { existsSync, readdirSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { SessionManager, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { SessionInfo } from "@earendil-works/pi-coding-agent";
import type { Run } from "../../shared/git.ts";
import { listCopies, sameFolderIn, topOf, worktreesFolders } from "../../shared/worktrees.ts";

export type Saved = SessionInfo & {
    // That of its working copy, or the name of the deleted one, if it is not the current one.
    branch?: string;
    // Its worktree was deleted: where to go on with it.
    gone?: { home: string };
};

// The sessions of qode's worktrees that no longer exist, to go on with in `home`. pi names the
// folder of a session after its working folder, so only those of this project are read.
async function listDeleted(main: string, home: string, custom: string | undefined): Promise<Saved[]> {
    const bases = worktreesFolders(main).map((folder) => `${folder}${sep}`);
    let folders = custom === undefined ? [] : [custom];
    if (custom === undefined) {
        const store = join(getAgentDir(), "sessions");
        const prefixes = bases.map((base) => `--${base.replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}`);
        try {
            folders = readdirSync(store)
                .filter((name) => prefixes.some((prefix) => name.startsWith(prefix)))
                .map((name) => join(store, name));
        } catch {
            return [];
        }
    }
    const found = (await Promise.all(folders.map((folder) => SessionManager.listAll(folder)))).flat();
    return found.flatMap((session) => {
        // As written, it can mix both separators on Windows.
        const cwd = resolve(session.cwd);
        const base = bases.find((each) => cwd.startsWith(each));
        return base && !existsSync(cwd) ? [{ ...session, branch: cwd.slice(base.length).split(sep)[0]!, gone: { home } }] : [];
    });
}

// pi saves sessions by folder, so those of the project are also the ones of its other working
// copies, deleted ones included: from newest to oldest. `custom` is the sessions folder, if it
// is not pi's default.
export async function listProject(run: Run, cwd: string, custom: string | undefined): Promise<Saved[]> {
    const [own, root, copies] = await Promise.all([SessionManager.list(cwd, custom), topOf(run, cwd), listCopies(run, cwd)]);
    const main = copies[0]?.path;
    if (root === undefined || main === undefined) {
        return own;
    }
    const theirs = await Promise.all(
        copies
            .filter(({ path }) => path !== root)
            .map(async ({ path, branch }): Promise<Saved[]> => {
                const found = await SessionManager.list(sameFolderIn(root, cwd, path), custom);
                return found.map((session) => ({ ...session, branch: branch ?? basename(path) }));
            }),
    );
    const here: Saved[] = [...own, ...theirs.flat()];
    // One already brought out of its deleted worktree is in its copy.
    const copied = new Set(here.flatMap(({ parentSessionPath }) => (parentSessionPath ? [resolve(parentSessionPath)] : [])));
    const deleted = await listDeleted(main, sameFolderIn(root, cwd, main), custom);
    return [...here, ...deleted.filter(({ path }) => !copied.has(resolve(path)))].sort(
        (a, b) => b.modified.getTime() - a.modified.getTime(),
    );
}
