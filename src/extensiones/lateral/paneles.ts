import type { KeyId } from "@earendil-works/pi-tui";
import { TECLA_ESTADO, TECLA_TODOS } from "../../comun/atajos.ts";

// De arriba abajo, también en la barra de los contraídos.
export const PANELES = ["estado", "todos"] as const;
export type Panel = (typeof PANELES)[number];

export type Contraidos = ReadonlySet<Panel>;

export const TECLAS: Record<Panel, KeyId> = { estado: TECLA_ESTADO, todos: TECLA_TODOS };

export const COMANDOS: Record<Panel, string> = { estado: "qode:status", todos: "qode:todos" };
