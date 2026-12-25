import type { ThemeColor } from "@earendil-works/pi-coding-agent";

// Cuánta libertad tiene el agente. Es uno para todo el proceso: lo cambia la
// extensión `modos` y la de permisos lo lee en cada llamada.
//   plan: investiga y propone, sin cambiar nada.
//   manual: pregunta antes de cambiar algo o ejecutar un comando.
//   auto: edita el proyecto sin preguntar; los comandos preguntan.

export const MODOS = ["manual", "auto", "plan"] as const;
export type Modo = (typeof MODOS)[number];

export const COLOR_MODO: Record<Modo, ThemeColor> = { plan: "mdLink", manual: "muted", auto: "warning" };

// El de cada sesión nueva.
export const MODO_INICIAL: Modo = "manual";

// Con ella el modelo presenta su plan; solo existe para él en el modo plan.
export const HERRAMIENTA_PLAN = "present_plan";

// La clave de `setStatus()` con la que se muestra el modo debajo del chat.
export const ESTADO_MODO = "qode-modo";

let actual: Modo = MODO_INICIAL;

// Se emite por `pi.events` al cambiar de modo, para las herramientas que
// dependen de él.
export const EVENTO_MODO = "qode:modo";

export function modoActual() {
    return actual;
}

export function ponerModo(modo: Modo) {
    actual = modo;
}

export function esModo(valor: unknown): valor is Modo {
    return MODOS.some((modo) => modo === valor);
}
