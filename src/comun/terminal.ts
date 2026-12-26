import { spawn } from "node:child_process";
import type { TUI } from "@earendil-works/pi-tui";

const WINDOWS = process.platform === "win32";

// Lo que se escribe en la otra no queda al volver.
const OTRA_PANTALLA = "\x1b[?1049h";
const PANTALLA_NORMAL = "\x1b[?1049l";

export interface Programa {
    programa: string;
    args: readonly string[];
    carpeta: string;
}

/**
 * Le deja la terminal a un programa hasta que se cierra. Devuelve por qué falló, o
 * undefined si acabó bien. El agente sigue: por eso no vale `spawnSync`.
 *
 * `mensaje` es lo que se lee mientras, si el programa no dibuja en ella.
 */
export async function prestarTerminal(tui: TUI, programa: Programa, mensaje?: string): Promise<string | undefined> {
    // Sin volcar la conversación, que volverá a estar en su sitio.
    tui.stop({ preserveScreen: true });
    if (mensaje !== undefined) {
        tui.terminal.write(`${OTRA_PANTALLA}\x1b[2J\x1b[H${mensaje}`);
    }
    try {
        return await lanzar(programa, "inherit");
    } finally {
        if (mensaje !== undefined) {
            tui.terminal.write(PANTALLA_NORMAL);
        }
        tui.start();
        tui.requestRender(true);
    }
}

/** Abre un programa con ventana propia, que sigue aunque se cierre qode. Devuelve lo mismo. */
export function abrirVentana(programa: Programa) {
    return lanzar(programa, "ignore");
}

function lanzar({ programa, args, carpeta }: Programa, stdio: "inherit" | "ignore"): Promise<string | undefined> {
    return new Promise((resolver) => {
        // En Windows muchos son un .cmd, que solo abre su consola.
        const proceso = WINDOWS
            ? spawn([programa, ...args].map((parte) => `"${parte}"`).join(" "), { cwd: carpeta, stdio, shell: true })
            : spawn(programa, args, { cwd: carpeta, stdio, detached: stdio === "ignore" });
        if (stdio === "ignore") {
            proceso.unref();
        }
        proceso.on("error", (error) => resolver(error.message));
        proceso.on("close", (codigo, senal) => resolver(codigo === 0 ? undefined : String(codigo ?? senal)));
    });
}
