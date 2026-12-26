import { accessSync, constants, existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, join } from "node:path";

// Los editores que conoce qode, y cómo abre cada uno un archivo en una línea.

export interface Conocido {
    id: string;
    nombre: string;
    // El primero que esté instalado.
    programas: readonly string[];
    // Tiene ventana propia: no necesita la terminal.
    ventana?: boolean;
    // Lo que necesita para no devolver el control hasta que se cierra el archivo.
    espera?: string;
    args: (ruta: string, linea: number) => string[];
}

const conMas = (ruta: string, linea: number) => [`+${linea}`, ruta];
const conDosPuntos = (ruta: string, linea: number) => [`${ruta}:${linea}`];
const comoCode = (ruta: string, linea: number) => ["--goto", `${ruta}:${linea}`];

const CONOCIDOS: readonly Conocido[] = [
    { id: "nvim", nombre: "Neovim", programas: ["nvim"], args: conMas },
    { id: "vim", nombre: "Vim", programas: ["vim"], args: conMas },
    { id: "vi", nombre: "vi", programas: ["vi"], args: conMas },
    { id: "helix", nombre: "Helix", programas: ["hx", "helix"], args: conDosPuntos },
    { id: "nano", nombre: "nano", programas: ["nano"], args: conMas },
    { id: "micro", nombre: "micro", programas: ["micro"], args: conMas },
    { id: "kakoune", nombre: "Kakoune", programas: ["kak"], args: conMas },
    { id: "emacs", nombre: "Emacs", programas: ["emacs"], espera: "-nw", args: (ruta, linea) => ["-nw", ...conMas(ruta, linea)] },
    { id: "code", nombre: "VS Code", programas: ["code"], ventana: true, espera: "--wait", args: comoCode },
    { id: "codium", nombre: "VSCodium", programas: ["codium"], ventana: true, espera: "--wait", args: comoCode },
    { id: "cursor", nombre: "Cursor", programas: ["cursor"], ventana: true, espera: "--wait", args: comoCode },
    { id: "windsurf", nombre: "Windsurf", programas: ["windsurf"], ventana: true, espera: "--wait", args: comoCode },
    // En Arch, `zeditor`.
    { id: "zed", nombre: "Zed", programas: ["zed", "zeditor"], ventana: true, espera: "--wait", args: conDosPuntos },
    { id: "sublime", nombre: "Sublime Text", programas: ["subl"], ventana: true, espera: "--wait", args: conDosPuntos },
    { id: "notepad", nombre: "Notepad", programas: ["notepad"], ventana: true, args: (ruta) => [ruta] },
];

/** Lo que hay en este equipo, para poder probarlo con otro. */
export interface Equipo {
    entorno: NodeJS.ProcessEnv;
    casa: string;
    windows: boolean;
}

export const esteEquipo = (): Equipo => ({
    entorno: process.env,
    casa: homedir(),
    windows: process.platform === "win32",
});

export interface Editor {
    // Sin él, no es del catálogo: es el que el usuario configuró en su sistema.
    id?: string;
    nombre: string;
    programa: string;
    ventana: boolean;
    args: (ruta: string, linea: number) => string[];
    // El comando que, con un archivo detrás, espera a que se cierre.
    paraEsperar?: string;
}

/** Los del catálogo que están instalados. */
export function instalados(equipo: Equipo): Editor[] {
    return CONOCIDOS.flatMap((conocido) => {
        const programa = conocido.programas.find((nombre) => estaInstalado(nombre, equipo));
        return programa === undefined ? [] : [crear(conocido, programa, equipo)];
    });
}

/** El del catálogo con ese id, si está instalado. */
export function instalado(id: string | undefined, equipo: Equipo) {
    return id === undefined ? undefined : instalados(equipo).find((uno) => uno.id === id);
}

/**
 * El que el usuario ya usa: el ajuste `externalEditor` de Pi, $VISUAL o $EDITOR. Si no
 * dice ninguno, el primero instalado.
 */
export function delSistema(equipo: Equipo, dePi?: string): Editor | undefined {
    const { VISUAL, EDITOR } = equipo.entorno;
    const orden = [dePi, VISUAL, EDITOR].find((texto) => texto?.trim())?.trim().split(/\s+/);
    if (!orden) {
        return instalados(equipo)[0];
    }
    const [programa, ...args] = deOmarchy(orden, equipo);
    const nombre = basename(programa!).replace(/\.(exe|cmd)$/i, "");
    const conocido = CONOCIDOS.find(({ programas }) => programas.includes(nombre));
    // De uno desconocido no se sabe cómo se le dice la línea.
    return conocido
        ? crear(conocido, programa!, equipo)
        : { nombre, programa: programa!, ventana: false, args: (ruta) => [...args, ruta] };
}

function crear({ id, nombre, ventana = false, espera, args }: Conocido, programa: string, equipo: Equipo): Editor {
    return {
        id,
        nombre: id === "nvim" && tieneLazyVim(equipo) ? "LazyVim" : nombre,
        programa,
        ventana,
        args,
        paraEsperar: espera === undefined ? programa : `${programa} ${espera}`,
    };
}

function tieneLazyVim({ entorno, casa }: Equipo) {
    const config = entorno["XDG_CONFIG_HOME"] || join(casa, ".config");
    return existsSync(join(config, entorno["NVIM_APPNAME"] || "nvim", "lazyvim.json"));
}

// En Omarchy, $EDITOR es un lanzador que no admite la línea: se usa el que él abriría.
function deOmarchy(orden: string[], equipo: Equipo) {
    if (basename(orden[0]!) !== "omarchy-launch-editor") {
        return orden;
    }
    try {
        const elegido = readFileSync(join(equipo.casa, ".local/state/omarchy/defaults/editor"), "utf8").trim();
        return estaInstalado(elegido, equipo) ? [elegido] : orden;
    } catch {
        return orden;
    }
}

function estaInstalado(programa: string, { entorno, windows }: Equipo) {
    if (programa === "") {
        return false;
    }
    const finales = windows ? (entorno["PATHEXT"] || ".EXE;.CMD;.BAT").split(";") : [""];
    const carpetas = (entorno["PATH"] ?? entorno["Path"] ?? "").split(delimiter).filter(Boolean);
    return carpetas.some((carpeta) => finales.some((final) => sePuedeEjecutar(join(carpeta, programa + final))));
}

function sePuedeEjecutar(ruta: string) {
    try {
        accessSync(ruta, constants.X_OK);
        return statSync(ruta).isFile();
    } catch {
        return false;
    }
}
