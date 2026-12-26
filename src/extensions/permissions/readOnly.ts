// Reconoce los comandos que solo leen, para el modo plan. Al revés que
// peligrosos.ts, es una lista cerrada: lo que no se entiende del todo no pasa.

import { separate } from "./segments.ts";

type Check = (args: readonly string[]) => boolean;

const anyone: Check = () => true;
const without =
    (...forbiddenOnes: RegExp[]): Check =>
    (args) =>
        !args.some((arg) => forbiddenOnes.some((pattern) => pattern.test(arg)));
const optionsOnly: Check = (args) => args.every((arg) => arg.startsWith("-"));
const versionOnly: Check = (args) => args.length === 1 && args[0] === "--version";

// Los que listan sin argumentos, pero con un nombre lo crean: solo las opciones
// de listar, y un nombre solo si alguna de ellas lo pide.
function listing(options: RegExp, withName: RegExp): Check {
    return (args) =>
        args.every((arg) => !arg.startsWith("-") || options.test(arg)) &&
        (optionsOnly(args) || args.some((arg) => withName.test(arg)));
}

const startsWithPrefix =
    (...subcommands: string[]): Check =>
    ([firstOne]) =>
        firstOne !== undefined && subcommands.includes(firstOne);

// Git acepta abreviadas las opciones largas: «--outp» es «--output».
const withoutTyping = without(/^--(ou|ext|textc|filt)/);

const GIT = new Map<string, Check>([
    ...[
        "status", "diff", "log", "show", "blame", "shortlog", "describe", "rev-parse",
        "rev-list", "ls-files", "ls-tree", "cat-file", "merge-base", "count-objects",
    ].map((name) => [name, withoutTyping] as const),
    [
        "branch",
        listing(
            /^(-a|-r|-v|-vv|-l|--(all|remotes|list|show-current|verbose|merged|no-merged|contains|no-contains|points-at)|--(sort|format|merged|no-merged|contains|points-at)=.*)$/,
            /^(-l|--list|--merged|--no-merged|--contains|--no-contains|--points-at)$/,
        ),
    ],
    [
        "tag",
        listing(
            /^(-l|-n\d*|--list|--contains|--points-at|--(sort|format|contains|points-at)=.*)$/,
            /^(-l|--list|--contains|--points-at)$/,
        ),
    ],
    ["remote", (args) => args.length === 0 || args.join(" ") === "-v" || args[0] === "get-url"],
    ["stash", (args) => startsWithPrefix("list", "show")(args) && withoutTyping(args)],
    ["reflog", (args) => args.length === 0 || (args[0] === "show" && withoutTyping(args))],
    ["worktree", startsWithPrefix("list")],
    ["--version", anyone],
]);

const git: Check = (args) => {
    // Las demás opciones globales pueden cambiar la configuración y, con ella,
    // qué programas ejecuta.
    const rest = args[0] === "--no-pager" ? args.slice(1) : args;
    return GIT.get(rest[0] ?? "")?.(rest.slice(1)) ?? false;
};

const ORDERS = new Map<string, Check>([
    ...[
        "pwd", "whoami", "uname", "ls", "stat", "du", "df", "wc", "nl", "cut", "tr", "head", "cat",
        "which", "echo", "basename", "dirname", "realpath", "readlink", "true", "cmp",
    ].map((name) => [name, anyone] as const),
    // Entre carpetas leería también los archivos con claves.
    ["diff", without(/^-[^-]*r/, /^--r/)],
    // No termina nunca.
    ["tail", without(/^-[^-]*[fF]/, /^--(f|r)/)],
    // Compila una base de datos.
    ["file", without(/^-[^-]*C/, /^--c/)],
    ["tree", without(/^-[^-]*[oR]/, /^--o/)],
    ["sort", without(/^-[^-]*[oT]/, /^--(o|co|t)/)],
    // El segundo archivo es donde escribe.
    ["uniq", optionsOnly],
    ["date", (args) => args.every((arg) => arg === "-u" || arg.startsWith("+"))],
    // Para filtrar una salida. En una carpeta leería archivos con claves, y ya
    // está la herramienta grep.
    ["grep", without(/^-[^-]*[rRd]/, /^--(r|de|di)/)],
    ["git", git],
    ["node", versionOnly],
    ["npm", versionOnly],
    ["python", versionOnly],
    ["python3", versionOnly],
]);

// Una orden ya separada de las demás: su nombre y sus argumentos.
export function readOnlySegment([name, ...args]: readonly string[]) {
    return ORDERS.get(name!)?.(args) ?? false;
}

export function isReadOnly(command: string) {
    return separate(command.trim())?.every(readOnlySegment) ?? false;
}
