import type { KeyId } from "@earendil-works/pi-tui";
import { TECLA_ESTADO, TECLA_PANEL_CAMBIOS, TECLA_SESIONES, TECLA_TODOS } from "../../comun/atajos.ts";

// De arriba abajo, también en la barra de los contraídos.
export const PANELES = ["estado", "todos", "cambios", "sesiones"] as const;
export type Panel = (typeof PANELES)[number];

export type Contraidos = ReadonlySet<Panel>;

export const TECLAS: Record<Panel, KeyId> = {
    estado: TECLA_ESTADO,
    todos: TECLA_TODOS,
    cambios: TECLA_PANEL_CAMBIOS,
    sesiones: TECLA_SESIONES,
};

export const COMANDOS: Record<Panel, string> = {
    estado: "qode:status",
    todos: "qode:todos",
    cambios: "qode:changes-panel",
    sesiones: "qode:sessions",
};

// Los que empiezan contraídos hasta que el usuario los despliega.
export const CONTRAIDOS_AL_EMPEZAR: Contraidos = new Set<Panel>(["sesiones"]);

// Los que tienen algo que elegir: su atajo también les da el teclado.
export const CON_LISTA: ReadonlySet<Panel> = new Set<Panel>(["cambios", "sesiones"]);
