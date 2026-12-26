import { crearLinux } from "./linux.ts";
import { crearMacos } from "./macos.ts";
import type { Sistema } from "./tipos.ts";
import { crearWindows } from "./windows.ts";

const CREAR: Partial<Record<NodeJS.Platform, () => Sistema>> = {
    linux: crearLinux,
    darwin: crearMacos,
    win32: crearWindows,
};

/** El de este ordenador; undefined si qode no sabe mirar sus procesos. */
export const sistema: Sistema | undefined = CREAR[process.platform]?.();
