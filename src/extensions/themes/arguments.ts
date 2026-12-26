import { PALETTES_FOLDER } from "./catalog.ts";

// Subcomandos de Pi: se reconocen por el primer argumento antes de leer las
// opciones, y algunos rechazan las que no conocen.
const SUBCOMMANDS = new Set([
    "install",
    "remove",
    "uninstall",
    "update",
    "list",
    "config",
    "auth",
    "mcp",
]);

// Pi aplica el tema guardado al arrancar, antes de que las extensiones
// aporten temas con `resources_discover`; con `--theme` ya están cargados.
export function argumentsWithThemes(args: readonly string[]): string[] {
    const end = args.indexOf("--");
    const options = end === -1 ? args : args.slice(0, end);
    if (SUBCOMMANDS.has(noAgentFolder(options)[0] ?? "")) {
        return [...args];
    }
    const themes = ["--theme", PALETTES_FOLDER];
    return end === -1
        ? [...args, ...themes]
        : [...options, ...themes, ...args.slice(end)];
}

// Como `applyAgentDirArg()` de Pi, que quita `--agent-dir <carpeta>` antes de
// buscar el subcomando.
function noAgentFolder(options: readonly string[]): string[] {
    const rest: string[] = [];
    for (let i = 0; i < options.length; i++) {
        if (options[i] === "--agent-dir") {
            i++;
        } else {
            rest.push(options[i]!);
        }
    }
    return rest;
}
