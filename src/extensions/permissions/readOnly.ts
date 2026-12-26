// Reconoce los comandos que solo leen, para el modo plan. Al revés que
// peligrosos.ts, es una lista cerrada: lo que no se entiende del todo no pasa.

import { separar } from "./segments.ts";

type Comprobar = (args: readonly string[]) => boolean;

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

// Una orden ya separada de las demás: su nombre y sus argumentos.
export function ordenSoloLectura([nombre, ...args]: readonly string[]) {
    return ORDENES.get(nombre!)?.(args) ?? false;
}

export function esSoloLectura(comando: string) {
    return separar(comando.trim())?.every(ordenSoloLectura) ?? false;
}
