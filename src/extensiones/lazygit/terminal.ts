import { spawn } from "node:child_process";
import type { TUI } from "@earendil-works/pi-tui";

/**
 * Le deja la terminal a un programa hasta que se cierra. Devuelve por qué falló, o
 * undefined si acabó bien. El agente sigue: por eso no vale `spawnSync`.
 */
export async function prestarTerminal(tui: TUI, programa: string, carpeta: string): Promise<string | undefined> {
    // Sin volcar la conversación, que volverá a estar en su sitio.
    tui.stop({ preserveScreen: true });
    try {
        return await new Promise((resolver) => {
            const proceso = spawn(programa, [], { cwd: carpeta, stdio: "inherit" });
            proceso.on("error", (error) => resolver(error.message));
            proceso.on("close", (codigo, senal) => resolver(codigo === 0 ? undefined : String(codigo ?? senal)));
        });
    } finally {
        tui.start();
        tui.requestRender(true);
    }
}
