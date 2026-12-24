import type { ExtensionAPI, ExtensionContext, ThemeColor } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_MODO, nombreDeTecla } from "../../comun/atajos.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import {
    ESTADO_MODO,
    HERRAMIENTA_PLAN,
    MODOS,
    MODO_INICIAL,
    esModo,
    modoActual,
    ponerModo,
} from "../../comun/modo.ts";
import type { Modo } from "../../comun/modo.ts";
import { EVENTO_PLAN } from "../../comun/tareas.ts";
import type { AvisoPlan } from "../../comun/tareas.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { herramientaPlan } from "./plan.ts";
import { textos } from "./textos.ts";

const COLORES: Record<Modo, ThemeColor> = { plan: "mdLink", manual: "muted", auto: "warning" };

// Los modos plan, manual y auto: Shift+Tab o /mode para cambiar, y el actual
// debajo del chat. Qué permite cada uno lo decide la extensión de permisos.
export function modos(pi: ExtensionAPI) {
    let contexto: ExtensionContext | undefined;

    function mostrar() {
        if (contexto?.mode === "tui") {
            const { theme } = contexto.ui;
            const modo = modoActual();
            contexto.ui.setStatus(
                ESTADO_MODO,
                theme.fg(COLORES[modo], modo) + theme.fg("dim", ` · ${nombreDeTecla(TECLA_MODO)}`),
            );
        }
    }

    function cambiar(modo: Modo) {
        ponerModo(modo);
        const activas = pi.getActiveTools();
        const conPlan = modo === "plan";
        // Al reanudar una sesión, Pi activa las herramientas que tenía.
        if (activas.includes(HERRAMIENTA_PLAN) !== conPlan) {
            pi.setActiveTools(
                conPlan
                    ? [...activas, HERRAMIENTA_PLAN]
                    : activas.filter((nombre) => nombre !== HERRAMIENTA_PLAN),
            );
        }
        mostrar();
    }

    pi.registerTool(
        herramientaPlan((modo, pasos) => {
            cambiar(modo);
            pi.events.emit(EVENTO_PLAN, { pasos } satisfies AvisoPlan);
        }),
    );

    pi.on("session_start", (_e, ctx) => {
        contexto = ctx;
        // Como los permisos de sesión: auto nunca queda puesto sin querer.
        cambiar(MODO_INICIAL);
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        // Como en `razonamiento`: Pi reserva esta tecla para una acción suya.
        ctx.ui.onTerminalInput((datos) => {
            if (
                !matchesKey(datos, TECLA_MODO) ||
                isKeyRelease(datos) ||
                // En los menús las teclas son suyas.
                !esEditor(componenteConFoco(tui))
            ) {
                return undefined;
            }
            cambiar(MODOS[(MODOS.indexOf(modoActual()) + 1) % MODOS.length]!);
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        contexto = undefined;
    });

    function registrar() {
        pi.registerCommand("mode", {
            description: textos().descripcion,
            getArgumentCompletions: (prefijo) => {
                const escrito = prefijo.trim();
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
                const opciones = MODOS.filter(
                    (modo) => modo.startsWith(escrito) && modo !== escrito,
                ).map((modo) => ({
                    value: modo,
                    label: modo,
                    description: textos().modos[modo].replace(`${modo}: `, ""),
                }));
                return opciones.length > 0 ? opciones : null;
            },
            handler: async (argumentos, ctx) => {
                const { titulo, modos: descripciones, desconocido } = textos();
                let valor: string | undefined = argumentos.trim().toLowerCase();
                if (!valor) {
                    const respuesta = await ctx.ui.select(titulo, MODOS.map((modo) => descripciones[modo]));
                    valor = MODOS.find((modo) => descripciones[modo] === respuesta);
                }
                if (esModo(valor)) {
                    cambiar(valor);
                } else if (valor) {
                    ctx.ui.notify(desconocido(escaparLinea(valor), MODOS.join(", ")), "error");
                }
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
