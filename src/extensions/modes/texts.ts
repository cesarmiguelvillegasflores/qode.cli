import { createTexts } from "../../shared/language.ts";
import type { Mode } from "../../shared/mode.ts";

export const texts = createTexts({
    en: {
        description: "Choose the mode: plan, manual or auto",
        title: "Mode",
        // In the options of /mode.
        modes: {
            manual: "manual: asks before changing files or running commands",
            auto: "auto: does not ask; a model checks what could do harm and blocks it",
            plan: "plan: only reads and proposes a plan, changes nothing",
        } satisfies Record<Mode, string>,
        unknown: (name: string, modes: string) => `Unknown mode "${name}". Available: ${modes}`,
        plan: {
            title: "Plan",
            question: "Do you approve this plan?",
            manual: "Yes, and ask me before each change (manual)",
            auto: "Yes, and do it without asking (auto)",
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
            auto: "auto: no pregunta; un modelo revisa lo que puede hacer daño y lo bloquea",
            plan: "plan: solo lee y propone un plan, sin cambiar nada",
        },
        unknown: (name, modes) => `No conozco el modo «${name}». Disponibles: ${modes}`,
        plan: {
            title: "Plan",
            question: "¿Apruebas este plan?",
            manual: "Sí, y pregúntame antes de cada cambio (manual)",
            auto: "Sí, y hazlo sin preguntar (auto)",
            follow: "No, sigue planeando",
            approved: (mode) => `Plan aprobado · modo ${mode}`,
            pending: "Sin aprobar todavía: di qué cambiarías",
        },
    },
});
