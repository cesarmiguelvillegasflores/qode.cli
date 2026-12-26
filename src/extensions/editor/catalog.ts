import { accessSync, constants, existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, join } from "node:path";

// Los editores que conoce qode, y cómo abre cada uno un archivo en una línea.

export interface Known {
    id: string;
    name: string;
    // El primero que esté instalado.
    programs: readonly string[];
    // Tiene ventana propia: no necesita la terminal.
    windowInfo?: boolean;
    // Lo que necesita para no devolver el control hasta que se cierra el archivo.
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
    // En Arch, `zeditor`.
    { id: "zed", name: "Zed", programs: ["zed", "zeditor"], windowInfo: true, waiting: "--wait", args: withColon },
    { id: "sublime", name: "Sublime Text", programs: ["subl"], windowInfo: true, waiting: "--wait", args: withColon },
    { id: "notepad", name: "Notepad", programs: ["notepad"], windowInfo: true, args: (path) => [path] },
];

/** Lo que hay en este equipo, para poder probarlo con otro. */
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
    // Sin él, no es del catálogo: es el que el usuario configuró en su sistema.
    id?: string;
    name: string;
    program: string;
    windowInfo: boolean;
    args: (path: string, line: number) => string[];
    // El comando que, con un archivo detrás, espera a que se cierre.
    forWaiting?: string;
}

/** Los del catálogo que están instalados. */
export function installedOnes(machine: Machine): Editor[] {
    return KNOWN.flatMap((known) => {
        const program = known.programs.find((name) => isInstalled(name, machine));
        return program === undefined ? [] : [create(known, program, machine)];
    });
}

/** El del catálogo con ese id, si está instalado. */
export function installed(id: string | undefined, machine: Machine) {
    return id === undefined ? undefined : installedOnes(machine).find((candidate) => candidate.id === id);
}

/**
 * El que el usuario ya usa: el ajuste `externalEditor` de Pi, $VISUAL o $EDITOR. Si no
 * dice ninguno, el primero instalado.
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
    // De uno desconocido no se sabe cómo se le dice la línea.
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

// En Omarchy, $EDITOR es un lanzador que no admite la línea: se usa el que él abriría.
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
