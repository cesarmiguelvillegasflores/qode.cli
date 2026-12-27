import { execFile } from "node:child_process";

// Git reads shared by several extensions.

export type Run = (
    command: string,
    args: string[],
    options: { cwd: string; timeout: number },
) => Promise<{ code: number; stdout: string }>;

// What is read from git in the session's folder, which is sent as data, has changed: a
// repository was created or lazygit or the user's editor was closed.
export const REPOSITORY_EVENT = "qode:repository";

// Open lazygit (the `lazygit` extension).
export const LAZYGIT_EVENT = "qode:lazygit";

// A folder of git objects apart from the repository's, which it also reads from.
export interface ObjectStore {
    objects: string;
    shared: string;
}

export const storeEnvironment = ({ objects, shared }: ObjectStore) => ({
    GIT_OBJECT_DIRECTORY: objects,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: shared,
});

// The whole diff of a long file.
const OUTPUT = 64 * 1024 * 1024;

function runWith(environment?: Record<string, string>): Run {
    return (command, args, { cwd, timeout }) =>
        new Promise((resolveIt) => {
            const env = environment && { ...process.env, ...environment };
            execFile(command, args, { cwd, timeout, maxBuffer: OUTPUT, ...(env && { env }) }, (error, stdout) =>
                resolveIt({ code: error ? 1 : 0, stdout }),
            );
        });
}

// Like `pi.exec`, for what runs when no `pi` of the session works any more.
export const processRun: Run = runWith();

/** For what is kept in an object store apart. */
export const storeRun = (store: ObjectStore) => runWith(storeEnvironment(store));

const WAITING = 3000;

// Git's output, or undefined if it fails or there is no git.
export async function git(execute: Run, folder: string, args: string[], waiting = WAITING) {
    try {
        const { code, stdout } = await execute("git", args, {
            cwd: folder,
            timeout: waiting,
        });
        return code === 0 ? stdout : undefined;
    } catch {
        return undefined;
    }
}

export async function readBranch(execute: Run, folder: string) {
    const output = await git(execute, folder, ["branch", "--show-current"]);
    // Empty with a detached HEAD.
    return output?.trim() || undefined;
}
