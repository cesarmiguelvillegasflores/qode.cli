import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_MODO, modoActual } from "../../comun/modo.ts";
import { EVENTO_PLAN, EVENTO_TAREAS, HERRAMIENTA_TAREAS } from "../../comun/tareas.ts";
import type { AvisoPlan, AvisoTareas, Tarea } from "../../comun/tareas.ts";
import { herramientaTareas } from "./herramienta.ts";
import { crearTareas, recuperar } from "./lista.ts";

// Los todos: los escribe el modelo en un trabajo de varios pasos, o salen del
// plan aprobado, y los va marcando. Los dibuja la extensión `lateral`.
export function tareas(pi: ExtensionAPI) {
    let actuales: readonly Tarea[] = [];

    function poner(nuevas: readonly Tarea[]) {
        actuales = nuevas;
        pi.events.emit(EVENTO_TAREAS, { tareas: nuevas } satisfies AvisoTareas);
    }

    function activar() {
        const activas = pi.getActiveTools();
        const hacenFalta = modoActual() !== "plan";
        if (activas.includes(HERRAMIENTA_TAREAS) !== hacenFalta) {
            pi.setActiveTools(
                hacenFalta
                    ? [...activas, HERRAMIENTA_TAREAS]
                    : activas.filter((nombre) => nombre !== HERRAMIENTA_TAREAS),
            );
        }
    }

    pi.events.on(EVENTO_MODO, activar);

    pi.registerTool(herramientaTareas(() => actuales, poner));

    pi.events.on(EVENTO_PLAN, (datos) => poner(crearTareas((datos as AvisoPlan).pasos)));

    // Al reanudar, Pi activa las herramientas que tenía la sesión.
    const releer = (_e: unknown, ctx: ExtensionContext) => {
        activar();
        poner(recuperar(ctx.sessionManager.getBranch()));
    };
    pi.on("session_start", releer);
    // /tree lleva a otro punto de la conversación, con la lista de entonces.
    pi.on("session_tree", releer);
}
