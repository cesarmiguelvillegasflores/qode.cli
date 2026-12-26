import { homedir } from "node:os";
import { dirname, join, relative, isAbsolute } from "node:path";
import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { exists, realPath } from "../../shared/paths.ts";

/**
 * Whether it makes sense to offer a new repository in that folder. Not if there is already one
 * that git could not read, nor in the home folder or above it, which would gather everything
 * the user has.
 */
export function canBeCreated(folder: string, personal = homedir()) {
    const real = realPath(folder);
    const inside = relative(real, realPath(personal));
    if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
        return false;
    }
    for (let current = real; ; current = dirname(current)) {
        if (exists(join(current, ".git"))) {
            return false;
        }
        if (current === dirname(current)) {
            return true;
        }
    }
}

/** false if git fails or is not installed. It commits nothing: it only creates `.git`. */
export async function createRepository(execute: Run, folder: string) {
    return (await git(execute, folder, ["init", "--quiet"])) !== undefined;
}
