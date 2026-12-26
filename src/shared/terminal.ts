import { spawn } from "node:child_process";
import type { TUI } from "@earendil-works/pi-tui";

const WINDOWS = process.platform === "win32";

// Lo que se escribe en la otra no queda al volver.
const OTHER_SCREEN = "\x1b[?1049h";
const NORMAL_SCREEN = "\x1b[?1049l";

export interface Program {
    program: string;
    args: readonly string[];
    folder: string;
}

/**
 * Le deja la terminal a un programa hasta que se cierra. Devuelve por qué falló, o
 * undefined si acabó bien. El agente sigue: por eso no vale `spawnSync`.
 *
 * `mensaje` es lo que se lee mientras, si el programa no dibuja en ella.
 */
export async function lendTerminal(tui: TUI, program: Program, message?: string): Promise<string | undefined> {
    // Sin volcar la conversación, que volverá a estar en su sitio.
    tui.stop({ preserveScreen: true });
    if (message !== undefined) {
        tui.terminal.write(`${OTHER_SCREEN}\x1b[2J\x1b[H${message}`);
    }
    try {
        return await launch(program, "inherit");
    } finally {
        if (message !== undefined) {
            tui.terminal.write(NORMAL_SCREEN);
        }
        tui.start();
        tui.requestRender(true);
    }
}

/** Abre un programa con ventana propia, que sigue aunque se cierre qode. Devuelve lo mismo. */
export function openWindow(program: Program) {
    return launch(program, "ignore");
}

function launch({ program, args, folder }: Program, stdio: "inherit" | "ignore"): Promise<string | undefined> {
    return new Promise((resolveIt) => {
        // En Windows muchos son un .cmd, que solo abre su consola.
        const proc = WINDOWS
            ? spawn([program, ...args].map((part) => `"${part}"`).join(" "), { cwd: folder, stdio, shell: true })
            : spawn(program, args, { cwd: folder, stdio, detached: stdio === "ignore" });
        if (stdio === "ignore") {
            proc.unref();
        }
        proc.on("error", (error) => resolveIt(error.message));
        proc.on("close", (code, signalFlag) => resolveIt(code === 0 ? undefined : String(code ?? signalFlag)));
    });
}
