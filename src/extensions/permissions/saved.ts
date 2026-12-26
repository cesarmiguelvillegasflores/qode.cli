// Los permisos que se recuerdan entre sesiones. Van en la carpeta del agente,
// nunca en el proyecto: uno clonado podría traer los suyos.

import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

export const PERMISSIONS_FILE = "qode-permissions.json";
// The name it had before. Its rules, denials included, must not be lost.
export const OLD_PERMISSIONS_FILE = "qode-permisos.json";

export interface RuleList {
    // Reglas de comandos (reglas.ts).
    bash: string[];
    // Nombres exactos de herramientas.
    tools: string[];
}

export interface Permissions {
    allow: RuleList;
    deny: RuleList;
}

interface File extends Permissions {
    projects: Record<string, Permissions>;
}

// The old file stays in use while there is no new one: nothing is moved.
export function permissionsPath(folder = getAgentDir()) {
    const path = join(folder, PERMISSIONS_FILE);
    const old = join(folder, OLD_PERMISSIONS_FILE);
    return !existsSync(path) && existsSync(old) ? old : path;
}

function obj(value: unknown): Record<string, unknown> {
    if (value === undefined) {
        return {};
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error("invalid permissions file");
    }
    return value as Record<string, unknown>;
}

function texts(value: unknown): string[] {
    if (value === undefined) {
        return [];
    }
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) {
        throw new Error("invalid permissions file");
    }
    return value;
}

function list(value: unknown): RuleList {
    const { bash, tools } = obj(value);
    return { bash: texts(bash), tools: texts(tools) };
}

function permissions(value: unknown): Permissions {
    const { allow, deny } = obj(value);
    return { allow: list(allow), deny: list(deny) };
}

// Falla si el archivo está dañado: no se autoriza nada con él ni se sobrescribe.
function read(path: string): File {
    let text: string;
    try {
        text = readFileSync(path, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            text = "{}";
        } else {
            throw error;
        }
    }
    const data = obj(JSON.parse(text));
    return {
        ...permissions(data),
        projects: Object.fromEntries(
            Object.entries(obj(data["projects"])).map(([folder, value]) => [folder, permissions(value)]),
        ),
    };
}

const combine = (a: RuleList, b: RuleList | undefined): RuleList => ({
    bash: [...a.bash, ...(b?.bash ?? [])],
    tools: [...a.tools, ...(b?.tools ?? [])],
});

// Lo que vale en un proyecto: lo global y lo suyo. undefined si está dañado.
export function readPermissions(path: string, project: string): Permissions | undefined {
    try {
        const file = read(path);
        const theirs = file.projects[realpathSync(project)];
        return { allow: combine(file.allow, theirs?.allow), deny: combine(file.deny, theirs?.deny) };
    } catch {
        return undefined;
    }
}

// Solo lo del proyecto, que es lo que /permissions muestra y quita.
export function projectPermissions(path: string, project: string): Permissions {
    return read(path).projects[realpathSync(project)] ?? permissions({});
}

function change(path: string, project: string, change: (theirs: Permissions) => void) {
    const file = read(path);
    const folder = realpathSync(project);
    const theirs = (file.projects[folder] ??= permissions({}));
    change(theirs);
    mkdirSync(dirname(path), { recursive: true });
    // Escribir aparte y renombrar: quien lea nunca ve un archivo a medias.
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 });
    renameSync(temporary, path);
}

export function allowAlways(path: string, project: string, kind: keyof RuleList, rules: readonly string[]) {
    change(path, project, ({ allow }) => {
        allow[kind] = [...new Set([...allow[kind], ...rules])];
    });
}

export function removeRule(
    path: string,
    project: string,
    { decision, kind, rule }: { decision: keyof Permissions; kind: keyof RuleList; rule: string },
) {
    change(path, project, (theirs) => {
        theirs[decision][kind] = theirs[decision][kind].filter((another) => another !== rule);
    });
}
