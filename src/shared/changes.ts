import { lstat, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { git, readBranch } from "./git.ts";
import type { Run } from "./git.ts";

// Lo que hay sin confirmar en git: lo leen el panel de estado y la vista de
// cambios (/qode:changes).

export type ChangeKind = "modified" | "added" | "deleted" | "renamed";

export interface File {
    // Desde la raíz del repositorio.
    path: string;
    // La de antes, si se renombró.
    before?: string;
    kind: ChangeKind;
    more: number;
    less: number;
    // Sin líneas que contar ni mostrar: binario, demasiado grande o una carpeta.
    opaque?: boolean;
    // Git aún no lo conoce, así que no tiene diff.
    untracked?: boolean;
}

export interface Changes {
    root: string;
    // El commit con el que se compara, o el árbol vacío si aún no hay ninguno.
    base: string;
    files: File[];
}

// Una copia de trabajo del repositorio (git worktree): la principal es otra más.
export interface Tree {
    // El de su carpeta.
    name: string;
    // O el commit, si no está en ninguna.
    branch: string | undefined;
    changes: Changes;
}

// Más que las demás lecturas: en un repositorio grande, git mira cada archivo.
const WAITING = 10_000;
// Los archivos nuevos se leen enteros para contar sus líneas.
const MAX_SIZE = 1024 * 1024;
const COUNTED_NEW = 200;
const AT_ONCE = 16;

// Sin bloquear el índice, que puede estar usando el agente, ni ejecutar los
// programas que el repositorio tenga configurados.
const CAUTIOUS = ["--no-optional-locks", "--literal-pathspecs", "-c", "core.fsmonitor=false"];
const DIFF = [...CAUTIOUS, "diff", "--no-ext-diff", "--no-textconv", "--no-color", "--ignore-submodules=dirty", "-M"];

// undefined si la carpeta no es de un repositorio o git no responde.
export async function readChanges(execute: Run, folder: string): Promise<Changes | undefined> {
    const root = (await git(execute, folder, ["rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/, "");
    if (!root) {
        return undefined;
    }
    const base =
        (await git(execute, root, ["rev-parse", "--verify", "--quiet", "HEAD"])) ??
        (await git(execute, root, ["hash-object", "-t", "tree", "--stdin"]));
    if (!base) {
        return undefined;
    }
    const [followed, freshItems] = await Promise.all([
        git(execute, root, [...DIFF, "--raw", "--numstat", "-z", base.trim(), "--"], WAITING),
        git(execute, root, [...CAUTIOUS, "ls-files", "--others", "--exclude-standard", "-z"], WAITING),
    ]);
    if (followed === undefined || freshItems === undefined) {
        return undefined;
    }
    const untracked = await countNew(root, freshItems.split("\0").filter(Boolean));
    const files = [...readDiff(followed), ...untracked].sort((a, b) => (a.path < b.path ? -1 : 1));
    return { root, base: base.trim(), files };
}

/** Los de todas las copias de trabajo del repositorio, primero la de esa carpeta. */
export async function readTrees(execute: Run, folder: string): Promise<Tree[] | undefined> {
    const [current, branch, output] = await Promise.all([
        readChanges(execute, folder),
        readBranch(execute, folder),
        git(execute, folder, [...CAUTIOUS, "worktree", "list", "--porcelain", "-z"]),
    ]);
    if (!current) {
        return undefined;
    }
    const list = readWorktrees(output ?? "");
    const theirOne = list.find(({ path }) => path === current.root)?.branch ?? branch;
    const others = await Promise.all(
        list
            .filter(({ path }) => path !== current.root)
            .map(async ({ path, branch }): Promise<Tree | undefined> => {
                const changes = await readChanges(execute, path);
                return changes && { name: basename(path), branch, changes };
            }),
    );
    return [
        { name: basename(current.root), branch: theirOne, changes: current },
        ...others.filter((tree) => tree !== undefined),
    ];
}

// La salida de `git worktree list --porcelain -z`: los datos de cada uno, y uno vacío
// detrás. Sin los que no tienen archivos o cuya carpeta ya no está.
export function readWorktrees(output: string) {
    return output.split("\0\0").flatMap((block) => {
        const data = new Map(
            block.split("\0").map((line) => {
                const space = line.indexOf(" ");
                return space < 0 ? [line, ""] : [line.slice(0, space), line.slice(space + 1)];
            }),
        );
        const path = data.get("worktree");
        if (!path || data.has("bare") || data.has("prunable")) {
            return [];
        }
        return [{ path, branch: data.get("branch")?.replace(/^refs\/heads\//, "") ?? data.get("HEAD")?.slice(0, 7) }];
    });
}

export function addUp(files: readonly File[]) {
    return files.reduce(
        (total, { more, less }) => ({ more: total.more + more, less: total.less + less }),
        { more: 0, less: 0 },
    );
}

const KINDS: Record<string, ChangeKind> = { A: "added", D: "deleted", R: "renamed" };

// La salida de `git diff --raw --numstat -z`: primero qué le pasó a cada
// archivo y después sus líneas. Con -z las rutas van tal cual, sin comillas.
export function readDiff(output: string): File[] {
    const chunks = output.split("\0");
    const files = new Map<string, File>();
    for (let i = 0; i < chunks.length; ) {
        const chunk = chunks[i++]!;
        if (chunk.startsWith(":")) {
            const letter = chunk.split(" ").at(-1)![0]!;
            const double = letter === "R" || letter === "C";
            const before = double ? chunks[i++]! : undefined;
            const path = chunks[i++]!;
            files.set(path, {
                path,
                kind: KINDS[letter] ?? "modified",
                more: 0,
                less: 0,
                ...(before !== undefined && { before }),
            });
            continue;
        }
        const lines = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(chunk);
        if (!lines) {
            continue;
        }
        const [, more, less, writtenOne] = lines;
        // En los renombrados, la ruta de antes y la nueva van aparte.
        const path = writtenOne || chunks[(i += 2) - 1]!;
        const file = files.get(path);
        if (file && more === "-") {
            file.opaque = true;
        } else if (file) {
            file.more = Number(more);
            file.less = Number(less);
        }
    }
    return [...files.values()];
}

async function countNew(root: string, paths: string[]): Promise<File[]> {
    const files: File[] = paths.map((path) => ({
        path,
        kind: "added",
        more: 0,
        less: 0,
        untracked: true,
    }));
    const count = async (file: File) => {
        const text = await readText(join(root, file.path));
        if (text === undefined) {
            file.opaque = true;
        } else {
            file.more = linesOf(text).length;
        }
    };
    files.slice(COUNTED_NEW).forEach((file) => (file.opaque = true));
    for (let i = 0; i < Math.min(files.length, COUNTED_NEW); i += AT_ONCE) {
        await Promise.all(files.slice(i, Math.min(i + AT_ONCE, COUNTED_NEW)).map(count));
    }
    return files;
}

// undefined si no es un archivo normal (leer una tubería no terminaría nunca),
// es muy grande o es binario, que git reconoce igual: por un byte nulo.
async function readText(path: string): Promise<string | undefined> {
    try {
        const data = await lstat(path);
        if (!data.isFile() || data.size > MAX_SIZE) {
            return undefined;
        }
        const content = await readFile(path);
        return content.subarray(0, 8000).includes(0) ? undefined : content.toString("utf8");
    } catch {
        // Se borró mientras tanto o no se puede leer.
        return undefined;
    }
}

function linesOf(text: string) {
    const lines = text.split("\n");
    if (lines.at(-1) === "") {
        lines.pop();
    }
    return lines;
}

// Con más líneas, solo se enseñan los cambios y lo que los rodea.
const WHOLE_LINES = 20_000;

/** El archivo entero con sus cambios, como un diff, o solo sus trozos si es muy largo. */
export async function readWhole(execute: Run, changes: Changes, file: File) {
    const whole = await readDiffOf(execute, changes, file, WHOLE_LINES);
    return whole && whole.length > WHOLE_LINES ? readDiffOf(execute, changes, file) : whole;
}

// El diff de un archivo, como lo escribe git y sin su cabecera, con `alrededor` líneas
// sin cambios junto a las que cambiaron. undefined si no se puede mostrar.
export async function readDiffOf(
    execute: Run,
    { root, base }: Changes,
    { path, before, opaque, untracked }: File,
    around = 3,
): Promise<string[] | undefined> {
    if (opaque) {
        return undefined;
    }
    if (untracked) {
        const text = await readText(join(root, path));
        if (text === undefined) {
            return undefined;
        }
        const lines = linesOf(text);
        return lines.length === 0 ? [] : [`@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`)];
    }
    const paths = before === undefined ? [path] : [before, path];
    const output = await git(execute, root, [...DIFF, `-U${around}`, base, "--", ...paths], WAITING);
    if (output === undefined) {
        return undefined;
    }
    const lines = linesOf(output);
    const first = lines.findIndex((line) => line.startsWith("@@"));
    // Sin ningún trozo solo cambió el nombre o los permisos.
    return first < 0 ? [] : lines.slice(first);
}
