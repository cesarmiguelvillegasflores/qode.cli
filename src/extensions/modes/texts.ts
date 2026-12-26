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
            auto: "Carry it out in auto mode, without asking",
            manual: "Carry it out in manual mode, asking before each change",
            improve: "Write what to improve in the plan…",
            changes: (text: string) => `Changes asked for: ${text}`,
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
            auto: "Ejecutarlo en modo auto, sin preguntar",
            manual: "Ejecutarlo en modo manual, preguntando antes de cada cambio",
            improve: "Escribe qué mejorar del plan…",
            changes: (text) => `Cambios pedidos: ${text}`,
            approved: (mode) => `Plan aprobado · modo ${mode}`,
            pending: "Sin aprobar todavía: di qué cambiarías",
        },
    },
});
