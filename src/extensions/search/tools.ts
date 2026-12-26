// Herramientas de Pi que solo leen. Pi las trae desactivadas y el modelo busca
// con bash, que en qode pide permiso.
export const SEARCH = ["grep", "find", "ls"];

// Va al modelo, así que no se traduce. Hace falta porque Pi describe bash como
// la herramienta para "ls, grep, find, etc.".
export const RULE =
    "Use the grep, find and ls tools to search and list files instead of running those commands " +
    "with bash: they need no permission from the user, and bash does";

// Las que hay que activar, según las activas y el ajuste `defaultTools` de Pi.
export function toActivate(activeOnes: readonly string[], setting: unknown): string[] {
    // Sin read, el usuario ha quitado las herramientas de Pi (--no-tools,
    // --no-builtin-tools) o ha elegido otras.
    if (!activeOnes.includes("read")) {
        return [];
    }
    const entries = Array.isArray(setting) ? setting.filter((e) => typeof e === "string") : [];
    // Un nombre sin + ni - reemplaza la selección: es la lista completa que quiere.
    if (entries.some((e) => !/^[+-]/.test(e))) {
        return [];
    }
    return SEARCH.filter(
        (name) =>
            !activeOnes.includes(name) &&
            // Como en Pi, cuenta la última vez que se nombra.
            entries.findLast((e) => e.slice(1) === name) !== `-${name}`,
    );
}

export function hasSearch(activeOnes: readonly string[]) {
    return [...SEARCH, "bash"].every((name) => activeOnes.includes(name));
}
