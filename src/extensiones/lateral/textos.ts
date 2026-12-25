import { crearTextos } from "../../comun/idioma.ts";
import type { Panel } from "./paneles.ts";

export const textos = crearTextos({
    en: {
        paneles: { estado: "STATS", cambios: "CHANGES", todos: "TO-DOS" } satisfies Record<Panel, string>,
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
        antes: (n: number) => `↑ ${n} more`,
        despues: (n: number) => `↓ ${n} more`,
    },
    es: {
        paneles: { estado: "STATS", cambios: "CAMBIOS", todos: "TO-DOS" },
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
        antes: (n) => `↑ ${n} más`,
        despues: (n) => `↓ ${n} más`,
    },
});
