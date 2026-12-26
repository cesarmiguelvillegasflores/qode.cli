import { crearTextos } from "../../shared/language.ts";
import type { Modo } from "../../shared/mode.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Choose the mode: plan, manual or auto",
        titulo: "Mode",
        // En las opciones de /mode.
        modos: {
            manual: "manual: asks before changing files or running commands",
            auto: "auto: edits the project without asking; commands still ask",
            plan: "plan: only reads and proposes a plan, changes nothing",
        } satisfies Record<Modo, string>,
        desconocido: (nombre: string, modos: string) => `Unknown mode "${nombre}". Available: ${modos}`,
        plan: {
            titulo: "Plan",
            pregunta: "Do you approve this plan?",
            manual: "Yes, and ask me before each change (manual)",
            auto: "Yes, and edit without asking (auto)",
            seguir: "No, keep planning",
            aprobado: (modo: Modo) => `Plan approved · ${modo} mode`,
            pendiente: "Not approved yet: say what to change",
        },
    },
    es: {
        descripcion: "Elegir el modo: plan, manual o auto",
        titulo: "Modo",
        modos: {
            manual: "manual: pregunta antes de cambiar archivos o ejecutar comandos",
            auto: "auto: edita el proyecto sin preguntar; los comandos sí preguntan",
            plan: "plan: solo lee y propone un plan, sin cambiar nada",
        },
        desconocido: (nombre, modos) => `No conozco el modo «${nombre}». Disponibles: ${modos}`,
        plan: {
            titulo: "Plan",
            pregunta: "¿Apruebas este plan?",
            manual: "Sí, y pregúntame antes de cada cambio (manual)",
            auto: "Sí, y edita sin preguntar (auto)",
            seguir: "No, sigue planeando",
            aprobado: (modo) => `Plan aprobado · modo ${modo}`,
            pendiente: "Sin aprobar todavía: di qué cambiarías",
        },
    },
});
