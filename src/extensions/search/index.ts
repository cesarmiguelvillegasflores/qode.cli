import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { toActivate, RULE, hasSearch } from "./tools.ts";

// Activa grep, find y ls, para que el modelo explore el proyecto sin pedir
// permiso para cada búsqueda.
export function search(pi: ExtensionAPI) {
    pi.on("session_start", (event) => {
        // Pi conserva en /reload las herramientas activas de la sesión.
        if (event.reason === "reload") {
            return;
        }
        const activeOnes = pi.getActiveTools();
        const newOnes = toActivate(activeOnes, pi.getSettings().defaultTools);
        if (newOnes.length > 0) {
            // Pi ignora las que --tools o --exclude-tools dejan fuera.
            pi.setActiveTools([...activeOnes, ...newOnes]);
        }
    });

    pi.on("before_agent_start", (event) => {
        const options = event.systemPromptOptions;
        if (hasSearch(options.selectedTools)) {
            options.promptGuidelines.push(RULE);
        }
    });
}
