import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_PLAN, EVENTO_TAREAS, HERRAMIENTA_TAREAS } from "../../comun/tareas.ts";
import type { AvisoPlan, AvisoTareas, Tarea } from "../../comun/tareas.ts";
import { herramientaTareas } from "./herramienta.ts";
import { crearTareas, recuperar } from "./lista.ts";

// Los todos: al aprobar un plan, sus pasos pasan a ser la lista, y el modelo los
// va marcando. Los dibuja la extensión `lateral`.
export function tareas(pi: ExtensionAPI) {
    let actuales: readonly Tarea[] = [];

    function poner(nuevas: readonly Tarea[]) {
        actuales = nuevas;
        const activas = pi.getActiveTools();
        const hacenFalta = nuevas.length > 0;
        if (activas.includes(HERRAMIENTA_TAREAS) !== hacenFalta) {
            pi.setActiveTools(
                hacenFalta
                    ? [...activas, HERRAMIENTA_TAREAS]
                    : activas.filter((nombre) => nombre !== HERRAMIENTA_TAREAS),
            );
        }
        pi.events.emit(EVENTO_TAREAS, { tareas: nuevas } satisfies AvisoTareas);
    }

    pi.registerTool(herramientaTareas(() => actuales, poner));

    pi.events.on(EVENTO_PLAN, (datos) => poner(crearTareas((datos as AvisoPlan).pasos)));

    const releer = (_e: unknown, ctx: ExtensionContext) => poner(recuperar(ctx.sessionManager.getBranch()));
    pi.on("session_start", releer);
    // /tree lleva a otro punto de la conversación, con la lista de entonces.
    pi.on("session_tree", releer);
}
