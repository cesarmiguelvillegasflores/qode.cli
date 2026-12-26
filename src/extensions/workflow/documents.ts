import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { realPath } from "../../shared/paths.ts";
import { readDocument } from "./document.ts";
import type { WorkDocument } from "./document.ts";

// The task documents on disk. Writing one does not ask for permission, so nothing outside
// `odd/tasks/` of the project may be reached: not by the name, nor through a symbolic link.

export const FOLDER = "odd/tasks";
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
// Larger than this it is not a task document.
const MAX_SIZE = 1_000_000;

export function isName(name: unknown): name is string {
    return typeof name === "string" && NAME.test(name);
}

export function documentPath(root: string, name: string) {
    if (!isName(name)) {
        throw new Error(`"${name}" is not a valid name: lowercase letters, digits and dashes, at most 64.`);
    }
    const path = join(root, "odd", "tasks", `${name}.md`);
    // Following links from the project must end in that very place.
    if (realPath(path) !== join(realpathSync(root), "odd", "tasks", `${name}.md`)) {
        throw new Error(`${path} goes through a symbolic link: it is not read or written.`);
    }
    return path;
}

export function readText(root: string, name: string) {
    const path = documentPath(root, name);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) {
        return undefined;
    }
    if (!stat.isFile() || stat.size > MAX_SIZE) {
        throw new Error(`${path} is not a task document.`);
    }
    return readFileSync(path, "utf8");
}

export function writeText(root: string, name: string, text: string, options: { isNew?: boolean } = {}) {
    const path = documentPath(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, options.isNew ? { flag: "wx" } : {});
    return path;
}

export interface Work extends WorkDocument {
    name: string;
    // The folder of the working copy where this copy of the document is, and the file.
    root: string;
    path: string;
    modified: number;
}

// The documents of one working copy; those that cannot be read are left out.
export function listWorks(root: string): Work[] {
    let files: string[];
    try {
        files = readdirSync(join(root, "odd", "tasks"));
    } catch {
        return [];
    }
    return files.flatMap((file) => {
        const name = file.endsWith(".md") ? file.slice(0, -3) : "";
        if (!isName(name)) {
            return [];
        }
        try {
            const text = readText(root, name);
            const path = documentPath(root, name);
            return text === undefined
                ? []
                : [{ ...readDocument(text), name, root, path, modified: lstatSync(path).mtimeMs }];
        } catch {
            return [];
        }
    });
}

export function isDone({ tasks }: WorkDocument) {
    return tasks.length > 0 && tasks.every(({ status }) => status === "completed");
}
