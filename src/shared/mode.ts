import type { ThemeColor } from "@earendil-works/pi-coding-agent";

// Cuánta libertad tiene el agente. Es uno para todo el proceso: lo cambia la
// extensión `modos` y la de permisos lo lee en cada llamada.
//   plan: investiga y propone, sin cambiar nada.
//   manual: pregunta antes de cambiar algo o ejecutar un comando.
//   auto: edita el proyecto sin preguntar; los comandos preguntan.

export const MODES = ["manual", "auto", "plan"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_COLOR: Record<Mode, ThemeColor> = { plan: "mdLink", manual: "muted", auto: "warning" };

// El de cada sesión nueva.
export const INITIAL_MODE: Mode = "manual";

// Con ella el modelo presenta su plan; solo existe para él en el modo plan.
export const PLAN_TOOL = "present_plan";

// La clave de `setStatus()` con la que se muestra el modo debajo del chat.
export const MODE_STATUS = "qode-mode";

let current: Mode = INITIAL_MODE;

// Se emite por `pi.events` al cambiar de modo, para las herramientas que
// dependen de él.
export const MODE_EVENT = "qode:mode";

export function currentMode() {
    return current;
}

export function setMode(mode: Mode) {
    current = mode;
}

export function isMode(value: unknown): value is Mode {
    return MODES.some((mode) => mode === value);
}
