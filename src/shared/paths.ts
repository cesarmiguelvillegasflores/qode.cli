import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The same rules as pi's resolvePath(), which it does not export: if they drift apart, a path
// different from the one pi writes would be checked.
export function resolveLikePi(path: string, project: string) {
    if (path === "~") {
        return homedir();
    }
    if (path.startsWith("~/") || (sep === "\\" && path.startsWith("~\\"))) {
        return join(homedir(), path.slice(2));
    }
    return resolve(project, path.startsWith("file://") ? fileURLToPath(path) : path);
}

// From the project, or whole if it is outside.
export function visiblePath(path: string, project: string) {
    const relativeOne = relative(project, path);
    return relativeOne.startsWith("..") ? path : relativeOne;
}

export function exists(path: string) {
    return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

// Follows symbolic links. Of what does not exist yet, resolves the nearest existing folder.
// Fails with a broken link: writing to it would create its target, which can be anywhere.
export function realPath(path: string): string {
    if (exists(path)) {
        return realpathSync(path);
    }
    return join(realPath(dirname(path)), basename(path));
}
