// Reconoce los comandos que solo leen, para el modo plan. Al revés que
// peligrosos.ts, es una lista cerrada: lo que no se entiende del todo no pasa.

type Comprobar = (args: readonly string[]) => boolean;

// Un «>» que solo descarta la salida o junta los errores con ella.
const DESCARTE = /^(?:[12]?>\s?\/dev\/null|2>&1)(?=$|[\s;|&])/;
// Fuera de comillas pueden escribir, ejecutar otra cosa o nombrar archivos que
// no se ven en el comando.
const ESPECIALES = /[$`\\(){}<>#*?[\]!\n\r]/;

// Las órdenes unidas con |, &&, || o ;, cada una con sus argumentos. Devuelve
// undefined ante cualquier otra sintaxis de la shell.
function separar(comando: string): string[][] | undefined {
    const ordenes: string[][] = [[]];
    let palabra: string | undefined;
    const terminar = () => {
        if (palabra !== undefined) {
            ordenes.at(-1)!.push(palabra);
            palabra = undefined;
        }
    };
    for (let i = 0; i < comando.length; ) {
        const resto = comando.slice(i);
        const letra = comando[i]!;
        const descarte = palabra === undefined ? DESCARTE.exec(resto) : null;
        const union = /^(\|\||&&|\||;)/.exec(resto);
        if (descarte) {
            i += descarte[0].length;
        } else if (union) {
            terminar();
            ordenes.push([]);
            i += union[0].length;
        } else if (letra === " " || letra === "\t") {
            terminar();
            i++;
        } else if (letra === "'" || letra === '"') {
            const fin = comando.indexOf(letra, i + 1);
            const dentro = comando.slice(i + 1, fin);
            // Entre comillas dobles, la shell aún interpreta estos.
            if (fin === -1 || (letra === '"' && /[$`\\!]/.test(dentro))) {
                return undefined;
            }
            palabra = (palabra ?? "") + dentro;
            i = fin + 1;
        } else if (letra === "&" || ESPECIALES.test(letra)) {
            return undefined;
        } else {
            palabra = (palabra ?? "") + letra;
            i++;
        }
    }
    terminar();
    return ordenes.every((orden) => orden.length > 0) ? ordenes : undefined;
}

const cualquiera: Comprobar = () => true;
const sin =
    (...prohibidos: RegExp[]): Comprobar =>
    (args) =>
        !args.some((arg) => prohibidos.some((patron) => patron.test(arg)));
const soloOpciones: Comprobar = (args) => args.every((arg) => arg.startsWith("-"));
const soloVersion: Comprobar = (args) => args.length === 1 && args[0] === "--version";

// Los que listan sin argumentos, pero con un nombre lo crean: solo las opciones
// de listar, y un nombre solo si alguna de ellas lo pide.
function listado(opciones: RegExp, conNombre: RegExp): Comprobar {
    return (args) =>
        args.every((arg) => !arg.startsWith("-") || opciones.test(arg)) &&
        (soloOpciones(args) || args.some((arg) => conNombre.test(arg)));
}

const empiezaPor =
    (...subordenes: string[]): Comprobar =>
    ([primero]) =>
        primero !== undefined && subordenes.includes(primero);

// Git acepta abreviadas las opciones largas: «--outp» es «--output».
const sinEscribir = sin(/^--(ou|ext|textc|filt)/);

const GIT = new Map<string, Comprobar>([
    ...[
        "status", "diff", "log", "show", "blame", "shortlog", "describe", "rev-parse",
        "rev-list", "ls-files", "ls-tree", "cat-file", "merge-base", "count-objects",
    ].map((nombre) => [nombre, sinEscribir] as const),
    [
        "branch",
        listado(
            /^(-a|-r|-v|-vv|-l|--(all|remotes|list|show-current|verbose|merged|no-merged|contains|no-contains|points-at)|--(sort|format|merged|no-merged|contains|points-at)=.*)$/,
            /^(-l|--list|--merged|--no-merged|--contains|--no-contains|--points-at)$/,
        ),
    ],
    [
        "tag",
        listado(
            /^(-l|-n\d*|--list|--contains|--points-at|--(sort|format|contains|points-at)=.*)$/,
            /^(-l|--list|--contains|--points-at)$/,
        ),
    ],
    ["remote", (args) => args.length === 0 || args.join(" ") === "-v" || args[0] === "get-url"],
    ["stash", (args) => empiezaPor("list", "show")(args) && sinEscribir(args)],
    ["reflog", (args) => args.length === 0 || (args[0] === "show" && sinEscribir(args))],
    ["worktree", empiezaPor("list")],
    ["--version", cualquiera],
]);

const git: Comprobar = (args) => {
    // Las demás opciones globales pueden cambiar la configuración y, con ella,
    // qué programas ejecuta.
    const resto = args[0] === "--no-pager" ? args.slice(1) : args;
    return GIT.get(resto[0] ?? "")?.(resto.slice(1)) ?? false;
};

const ORDENES = new Map<string, Comprobar>([
    ...[
        "pwd", "whoami", "uname", "ls", "stat", "du", "df", "wc", "nl", "cut", "tr", "head", "cat",
        "which", "echo", "basename", "dirname", "realpath", "readlink", "true", "cmp",
    ].map((nombre) => [nombre, cualquiera] as const),
    // Entre carpetas leería también los archivos con claves.
    ["diff", sin(/^-[^-]*r/, /^--r/)],
    // No termina nunca.
    ["tail", sin(/^-[^-]*[fF]/, /^--(f|r)/)],
    // Compila una base de datos.
    ["file", sin(/^-[^-]*C/, /^--c/)],
    ["tree", sin(/^-[^-]*[oR]/, /^--o/)],
    ["sort", sin(/^-[^-]*[oT]/, /^--(o|co|t)/)],
    // El segundo archivo es donde escribe.
    ["uniq", soloOpciones],
    ["date", (args) => args.every((arg) => arg === "-u" || arg.startsWith("+"))],
    // Para filtrar una salida. En una carpeta leería archivos con claves, y ya
    // está la herramienta grep.
    ["grep", sin(/^-[^-]*[rRd]/, /^--(r|de|di)/)],
    ["git", git],
    ["node", soloVersion],
    ["npm", soloVersion],
    ["python", soloVersion],
    ["python3", soloVersion],
]);

export function esSoloLectura(comando: string) {
    const ordenes = separar(comando.trim());
    return (
        ordenes !== undefined &&
        ordenes.every(([nombre, ...args]) => ORDENES.get(nombre!)?.(args) ?? false)
    );
}
