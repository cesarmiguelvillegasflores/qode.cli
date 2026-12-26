import { createLinux } from "./linux.ts";
import { createMacos } from "./macos.ts";
import type { System } from "./types.ts";
import { createWindows } from "./windows.ts";

const CREATE: Partial<Record<NodeJS.Platform, () => System>> = {
    linux: createLinux,
    darwin: createMacos,
    win32: createWindows,
};

/** This computer's; undefined if qode cannot look at its processes. */
export const system: System | undefined = CREATE[process.platform]?.();
