import { realpathSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { exists, resolveLikePi, realPath } from "../../shared/paths.ts";

export type Location =
    | { kind: "inside" | "outside"; target: string }
    // Could not be checked: it must be treated with the same caution as "outside".
    | { kind: "uncertain" };

// The project's folder, without links.
export function realRoot(project: string) {
    return realpathSync(project);
}

function contains(folder: string, path: string) {
    const relativeOne = relative(folder, path);
    return (
        relativeOne !== ".." &&
        !relativeOne.startsWith(`..${sep}`) &&
        !isAbsolute(relativeOne)
    );
}

export function locate(
    path: string,
    project: string,
    { mustExist = false } = {},
): Location {
    try {
        const absolute = resolveLikePi(path, project);
        if (mustExist && !exists(absolute)) {
            return { kind: "uncertain" };
        }
        const target = realPath(absolute);
        const kind = contains(realRoot(project), target) ? "inside" : "outside";
        return { kind, target };
    } catch {
        return { kind: "uncertain" };
    }
}

/** Whether it is one of those files or folders of the project, or is inside one. */
export function isAllowedPath(path: string, allowed: readonly string[], project: string) {
    const target = locate(path, project);
    return (
        target.kind === "inside" &&
        allowed.some((entry) => {
            const folder = locate(entry, project);
            return folder.kind === "inside" && contains(folder.target, target.target);
        })
    );
}
