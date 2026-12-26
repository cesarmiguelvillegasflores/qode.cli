import { accessSync, constants, existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, join } from "node:path";

// The editors qode knows, and how each opens a file at a line.

export interface Known {
    id: string;
    name: string;
    // The first one that is installed.
    programs: readonly string[];
    // It has its own window: it does not need the terminal.
    windowInfo?: boolean;
    // What it needs so as not to return control until the file is closed.
    waiting?: string;
    args: (path: string, line: number) => string[];
}

const withMore = (path: string, line: number) => [`+${line}`, path];
const withColon = (path: string, line: number) => [`${path}:${line}`];
const likeCode = (path: string, line: number) => ["--goto", `${path}:${line}`];

const KNOWN: readonly Known[] = [
    { id: "nvim", name: "Neovim", programs: ["nvim"], args: withMore },
    { id: "vim", name: "Vim", programs: ["vim"], args: withMore },
    { id: "vi", name: "vi", programs: ["vi"], args: withMore },
    { id: "helix", name: "Helix", programs: ["hx", "helix"], args: withColon },
    { id: "nano", name: "nano", programs: ["nano"], args: withMore },
    { id: "micro", name: "micro", programs: ["micro"], args: withMore },
    { id: "kakoune", name: "Kakoune", programs: ["kak"], args: withMore },
    { id: "emacs", name: "Emacs", programs: ["emacs"], waiting: "-nw", args: (path, line) => ["-nw", ...withMore(path, line)] },
    { id: "code", name: "VS Code", programs: ["code"], windowInfo: true, waiting: "--wait", args: likeCode },
    { id: "codium", name: "VSCodium", programs: ["codium"], windowInfo: true, waiting: "--wait", args: likeCode },
    { id: "cursor", name: "Cursor", programs: ["cursor"], windowInfo: true, waiting: "--wait", args: likeCode },
    { id: "windsurf", name: "Windsurf", programs: ["windsurf"], windowInfo: true, waiting: "--wait", args: likeCode },
    // On Arch, `zeditor`.
    { id: "zed", name: "Zed", programs: ["zed", "zeditor"], windowInfo: true, waiting: "--wait", args: withColon },
    { id: "sublime", name: "Sublime Text", programs: ["subl"], windowInfo: true, waiting: "--wait", args: withColon },
    { id: "notepad", name: "Notepad", programs: ["notepad"], windowInfo: true, args: (path) => [path] },
];

/** What is on this machine, so it can be tested with another one. */
export interface Machine {
    environment: NodeJS.ProcessEnv;
    home: string;
    windows: boolean;
}

export const thisMachine = (): Machine => ({
    environment: process.env,
    home: homedir(),
    windows: process.platform === "win32",
});

export interface Editor {
    // Without it, it is not from the catalog: it is the one the user configured in their
    // system.
    id?: string;
    name: string;
    program: string;
    windowInfo: boolean;
    args: (path: string, line: number) => string[];
    // The command that, with a file after it, waits for it to be closed.
    forWaiting?: string;
}

/** Those from the catalog that are installed. */
export function installedOnes(machine: Machine): Editor[] {
    return KNOWN.flatMap((known) => {
        const program = known.programs.find((name) => isInstalled(name, machine));
        return program === undefined ? [] : [create(known, program, machine)];
    });
}

/** The one in the catalog with that id, if it is installed. */
export function installed(id: string | undefined, machine: Machine) {
    return id === undefined ? undefined : installedOnes(machine).find((candidate) => candidate.id === id);
}

/**
 * The one the user already uses: pi's `externalEditor` setting, $VISUAL or $EDITOR. If none
 * says, the first one installed.
 */
export function fromSystem(machine: Machine, fromPi?: string): Editor | undefined {
    const { VISUAL, EDITOR } = machine.environment;
    const order = [fromPi, VISUAL, EDITOR].find((text) => text?.trim())?.trim().split(/\s+/);
    if (!order) {
        return installedOnes(machine)[0];
    }
    const [program, ...args] = fromOmarchy(order, machine);
    const name = basename(program!).replace(/\.(exe|cmd)$/i, "");
    const known = KNOWN.find(({ programs }) => programs.includes(name));
    // For an unknown one, how to tell it the line is not known.
    return known
        ? create(known, program!, machine)
        : { name, program: program!, windowInfo: false, args: (path) => [...args, path] };
}

function create({ id, name, windowInfo = false, waiting, args }: Known, program: string, machine: Machine): Editor {
    return {
        id,
        name: id === "nvim" && hasLazyVim(machine) ? "LazyVim" : name,
        program,
        windowInfo,
        args,
        forWaiting: waiting === undefined ? program : `${program} ${waiting}`,
    };
}

function hasLazyVim({ environment, home }: Machine) {
    const config = environment["XDG_CONFIG_HOME"] || join(home, ".config");
    return existsSync(join(config, environment["NVIM_APPNAME"] || "nvim", "lazyvim.json"));
}

// On Omarchy, $EDITOR is a launcher that does not take the line: the one it would open is used.
function fromOmarchy(order: string[], machine: Machine) {
    if (basename(order[0]!) !== "omarchy-launch-editor") {
        return order;
    }
    try {
        const picked = readFileSync(join(machine.home, ".local/state/omarchy/defaults/editor"), "utf8").trim();
        return isInstalled(picked, machine) ? [picked] : order;
    } catch {
        return order;
    }
}

function isInstalled(program: string, { environment, windows }: Machine) {
    if (program === "") {
        return false;
    }
    const finals = windows ? (environment["PATHEXT"] || ".EXE;.CMD;.BAT").split(";") : [""];
    const folders = (environment["PATH"] ?? environment["Path"] ?? "").split(delimiter).filter(Boolean);
    return folders.some((folder) => finals.some((end) => canRun(join(folder, program + end))));
}

function canRun(path: string) {
    try {
        accessSync(path, constants.X_OK);
        return statSync(path).isFile();
    } catch {
        return false;
    }
}
