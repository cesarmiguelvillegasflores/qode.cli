import { createLinux } from "./linux.ts";
import { createMacos } from "./macos.ts";
import type { System } from "./types.ts";
import { createWindows } from "./windows.ts";

const CREATE: Partial<Record<NodeJS.Platform, () => System>> = {
    linux: createLinux,
    darwin: createMacos,
    win32: createWindows,
};

/** El de este ordenador; undefined si qode no sabe mirar sus procesos. */
export const system: System | undefined = CREATE[process.platform]?.();
