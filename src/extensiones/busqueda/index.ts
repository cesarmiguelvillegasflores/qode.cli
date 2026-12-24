import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { porActivar, REGLA, tieneBusqueda } from "./herramientas.ts";

// Activa grep, find y ls, para que el modelo explore el proyecto sin pedir
// permiso para cada búsqueda.
export function busqueda(pi: ExtensionAPI) {
    pi.on("session_start", (evento) => {
        // Pi conserva en /reload las herramientas activas de la sesión.
        if (evento.reason === "reload") {
            return;
        }
        const activas = pi.getActiveTools();
        const nuevas = porActivar(activas, pi.getSettings().defaultTools);
        if (nuevas.length > 0) {
            // Pi ignora las que --tools o --exclude-tools dejan fuera.
            pi.setActiveTools([...activas, ...nuevas]);
        }
    });

    pi.on("before_agent_start", (evento) => {
        const opciones = evento.systemPromptOptions;
        if (tieneBusqueda(opciones.selectedTools)) {
            opciones.promptGuidelines.push(REGLA);
        }
    });
}
