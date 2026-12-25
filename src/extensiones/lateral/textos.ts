import { crearTextos } from "../../comun/idioma.ts";
import type { Panel } from "./paneles.ts";

export const textos = crearTextos({
    en: {
        paneles: { estado: "STATS", todos: "Todos", cambios: "Changes" } satisfies Record<Panel, string>,
        proyecto: "Project",
        rama: "Branch",
        modelo: "Model",
        sinModelo: "none · /login",
        modo: "Mode",
        sesion: "Session",
        sesionNueva: "New session",
        integraciones: "Integrations",
        ninguna: "none",
        otras: (n: number) => `+${n} more`,
        cuenta: (hechas: number, total: number) => `${hechas} of ${total}`,
        elegirCambio: "Choose a change in the Changes panel",
        sinCambios: "No changes yet",
        verCambios: (tecla: string) => `See all · ${tecla}`,
        leyendo: "Reading…",
        noCabe: (columnas: number, filas: number) =>
            `The side panels need a terminal of at least ${columnas}×${filas}`,
        sinTodos: (tecla: string) =>
            `No steps yet. They appear when the agent takes on work with several steps, or when you approve a plan (${tecla}).`,
        antes: (n: number) => `↑ ${n} more`,
        despues: (n: number) => `↓ ${n} more`,
    },
    es: {
        paneles: { estado: "STATS", todos: "Todos", cambios: "Cambios" },
        proyecto: "Proyecto",
        rama: "Rama",
        modelo: "Modelo",
        sinModelo: "ninguno · /login",
        modo: "Modo",
        sesion: "Sesión",
        sesionNueva: "Nueva sesión",
        integraciones: "Integraciones",
        ninguna: "ninguno",
        otras: (n) => `+${n} más`,
        cuenta: (hechas, total) => `${hechas} de ${total}`,
        elegirCambio: "Elegir un cambio en el panel Cambios",
        sinCambios: "Aún no hay cambios",
        verCambios: (tecla) => `Ver todos · ${tecla}`,
        leyendo: "Leyendo…",
        noCabe: (columnas, filas) =>
            `Los paneles laterales necesitan una terminal de al menos ${columnas}×${filas}`,
        sinTodos: (tecla) =>
            `Aún no hay pasos. Salen cuando el agente hace un trabajo de varios pasos o cuando apruebas un plan (${tecla}).`,
        antes: (n) => `↑ ${n} más`,
        despues: (n) => `↓ ${n} más`,
    },
});
