import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_MODO, nombreDeTecla } from "../../shared/shortcuts.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import {
    COLOR_MODO,
    EVENTO_MODO,
    ESTADO_MODO,
    HERRAMIENTA_PLAN,
    MODOS,
    MODO_INICIAL,
    esModo,
    modoActual,
    ponerModo,
} from "../../shared/mode.ts";
import type { Modo } from "../../shared/mode.ts";
import { EVENTO_PLAN } from "../../shared/tasks.ts";
import type { AvisoPlan } from "../../shared/tasks.ts";
import { escaparLinea } from "../../shared/text.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../shared/tui.ts";
import { herramientaPlan } from "./plan.ts";
import { textos } from "./texts.ts";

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
                theme.fg(COLOR_MODO[modo], modo) + theme.fg("dim", ` · ${nombreDeTecla(TECLA_MODO)}`),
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
        pi.events.emit(EVENTO_MODO, modo);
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
