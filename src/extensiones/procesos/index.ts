import { createLocalBashOperations } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_PROCESOS } from "../../comun/procesos.ts";
import type { AvisoProcesos, Proceso } from "../../comun/procesos.ts";
import { leerProcesos } from "./lista.ts";
import { comandoDelUsuario, marcar } from "./marca.ts";

const CADA = 2000;

// Va al modelo, así que no se traduce. Sin ella espera a un servidor que no acaba.
export const REGLA =
    "bash waits for the command to end, so run servers, watchers and anything else that keeps running in the " +
    "background, with its output in a file outside the project (npm run dev > /tmp/dev.log 2>&1 &), and read " +
    "that file to check that it started. The user sees what is running in a panel";

// Lo que sigue en marcha después de que acabe su comando, como un servidor local. Lo
// dibuja la extensión `lateral`.
export function procesos(pi: ExtensionAPI) {
    let detener = () => {};

    pi.on("session_start", (_e, ctx) => {
        marcar(process.env, { qode: process.pid, proyecto: ctx.cwd });
        detener();
        if (ctx.mode === "tui" && process.platform === "linux") {
            detener = vigilar(ctx.cwd, (lista) => {
                pi.events.emit(EVENTO_PROCESOS, { procesos: lista } satisfies AvisoProcesos);
            });
        }
    });
    pi.on("session_shutdown", () => {
        detener();
        detener = () => {};
    });

    pi.on("user_bash", () => {
        // Con otro shell elegido en los ajustes, lo ejecuta Pi, que sabe abrirlo.
        if (process.platform !== "linux" || pi.getSettings().shellPath) {
            return undefined;
        }
        const local = createLocalBashOperations();
        return {
            operations: {
                exec: (comando, carpeta, opciones) => local.exec(comandoDelUsuario(comando), carpeta, opciones),
            },
        };
    });

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        if (systemPromptOptions.selectedTools.includes("bash")) {
            systemPromptOptions.promptGuidelines.push(REGLA);
        }
    });
}

// Avisa solo cuando la lista cambia.
function vigilar(proyecto: string, avisar: (lista: Proceso[]) => void) {
    let activo = true;
    let anterior = "";
    let reloj: NodeJS.Timeout | undefined;
    const mirar = async () => {
        try {
            const lista = await leerProcesos(proyecto);
            const clave = JSON.stringify(lista.map(({ pid, comando }) => [pid, comando]));
            if (activo && clave !== anterior) {
                anterior = clave;
                avisar(lista);
            }
        } catch {
            // Se queda lo que se sabía.
        }
        if (activo) {
            // Que no impida a qode terminar.
            reloj = setTimeout(mirar, CADA).unref();
        }
    };
    void mirar();
    return () => {
        activo = false;
        clearTimeout(reloj);
    };
}
