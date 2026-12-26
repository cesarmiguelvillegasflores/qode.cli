import { createTexts } from "../../shared/language.ts";
import type { Mode } from "../../shared/mode.ts";

export const texts = createTexts({
    en: {
        description: "Choose the mode: plan, manual or auto",
        title: "Mode",
        // En las opciones de /mode.
        modes: {
            manual: "manual: asks before changing files or running commands",
            auto: "auto: edits the project without asking; commands still ask",
            plan: "plan: only reads and proposes a plan, changes nothing",
        } satisfies Record<Mode, string>,
        unknown: (name: string, modes: string) => `Unknown mode "${name}". Available: ${modes}`,
        plan: {
            title: "Plan",
            question: "Do you approve this plan?",
            manual: "Yes, and ask me before each change (manual)",
            auto: "Yes, and edit without asking (auto)",
            follow: "No, keep planning",
            approved: (mode: Mode) => `Plan approved · ${mode} mode`,
            pending: "Not approved yet: say what to change",
        },
    },
    es: {
        description: "Elegir el modo: plan, manual o auto",
        title: "Modo",
        modes: {
            manual: "manual: pregunta antes de cambiar archivos o ejecutar comandos",
            auto: "auto: edita el proyecto sin preguntar; los comandos sí preguntan",
            plan: "plan: solo lee y propone un plan, sin cambiar nada",
        },
        unknown: (name, modes) => `No conozco el modo «${name}». Disponibles: ${modes}`,
        plan: {
            title: "Plan",
            question: "¿Apruebas este plan?",
            manual: "Sí, y pregúntame antes de cada cambio (manual)",
            auto: "Sí, y edita sin preguntar (auto)",
            follow: "No, sigue planeando",
            approved: (mode) => `Plan aprobado · modo ${mode}`,
            pending: "Sin aprobar todavía: di qué cambiarías",
        },
    },
});
