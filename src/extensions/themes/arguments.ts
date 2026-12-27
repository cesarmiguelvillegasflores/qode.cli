import { PALETTES_FOLDER } from "./catalog.ts";

// Pi's subcommands: they are recognized by the first argument before reading the options, and
// some reject those they do not know.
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

// Pi applies the saved theme on startup, before the extensions provide themes with
// `resources_discover`; with `--theme` they are already loaded.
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

// Like pi's `applyAgentDirArg()`, which removes `--agent-dir <folder>` before looking for the
// subcommand.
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
