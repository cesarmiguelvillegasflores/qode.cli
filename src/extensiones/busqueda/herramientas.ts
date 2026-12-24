// Herramientas de Pi que solo leen. Pi las trae desactivadas y el modelo busca
// con bash, que en qode pide permiso.
export const BUSQUEDA = ["grep", "find", "ls"];

// Va al modelo, así que no se traduce. Hace falta porque Pi describe bash como
// la herramienta para "ls, grep, find, etc.".
export const REGLA =
    "Use the grep, find and ls tools to search and list files instead of running those commands " +
    "with bash: they need no permission from the user, and bash does";

// Las que hay que activar, según las activas y el ajuste `defaultTools` de Pi.
export function porActivar(activas: readonly string[], ajuste: unknown): string[] {
    // Sin read, el usuario ha quitado las herramientas de Pi (--no-tools,
    // --no-builtin-tools) o ha elegido otras.
    if (!activas.includes("read")) {
        return [];
    }
    const entradas = Array.isArray(ajuste) ? ajuste.filter((e) => typeof e === "string") : [];
    // Un nombre sin + ni - reemplaza la selección: es la lista completa que quiere.
    if (entradas.some((e) => !/^[+-]/.test(e))) {
        return [];
    }
    return BUSQUEDA.filter(
        (nombre) =>
            !activas.includes(nombre) &&
            // Como en Pi, cuenta la última vez que se nombra.
            entradas.findLast((e) => e.slice(1) === nombre) !== `-${nombre}`,
    );
}

export function tieneBusqueda(activas: readonly string[]) {
    return [...BUSQUEDA, "bash"].every((nombre) => activas.includes(nombre));
}
