import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS } from "../../comun/atajos.ts";
import { leerCambios, leerDiffDe, sumar } from "../../comun/cambios.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { desplazamientoX } from "../../comun/lado.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { transparentar } from "../../comun/transparencia.ts";
import { textos } from "./textos.ts";
import { ANCHO_VISTA, Vista } from "./vista.ts";

// Lo que hay sin confirmar en git, con el diff de cada archivo: /qode:changes o
// Ctrl+R.
export function cambios(pi: ExtensionAPI) {
    let abierto = false;

    async function abrir(ctx: ExtensionContext) {
        if (abierto) {
            return;
        }
        abierto = true;
        try {
            await mostrar(ctx);
        } catch (error) {
            ctx.ui.notify(
                textos().fallo(escaparLinea(error instanceof Error ? error.message : String(error))),
                "error",
            );
        } finally {
            abierto = false;
        }
    }

    async function mostrar(ctx: ExtensionContext) {
        const ejecutar = pi.exec.bind(pi);
        const leidos = await leerCambios(ejecutar, ctx.cwd);
        const t = textos();
        if (!leidos || leidos.archivos.length === 0) {
            ctx.ui.notify(leidos ? t.sinCambios : t.sinGit, "info");
            return;
        }
        if (ctx.mode !== "tui") {
            const { mas, menos } = sumar(leidos.archivos);
            ctx.ui.notify(t.resumen(leidos.archivos.length, mas, menos), "info");
            return;
        }
        const tuiActual = obtenerTui(ctx);
        // Fuera del borde del panel se ve la conversación.
        transparentar(tuiActual);
        await ctx.ui.custom<void>(
            (tui, theme, _teclas, terminar) => {
                const editor = buscarContenedor(tui)?.children.find(esEditor);
                return new Vista({
                    archivos: leidos.archivos,
                    leerDiff: (archivo) => leerDiffDe(ejecutar, leidos, archivo),
                    theme,
                    filasTerminal: () => tui.terminal.rows,
                    borde: (texto) => editor?.borderColor?.(texto) ?? texto,
                    redibujar: () => tui.requestRender(),
                    cerrar: () => terminar(),
                });
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: ANCHO_VISTA,
                    // Durante una lección de la ayuda, null va a su izquierda.
                    offsetX: desplazamientoX(ANCHO_VISTA, tuiActual.terminal.columns),
                },
            },
        );
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        ctx.ui.onTerminalInput((datos) => {
            // En los menús las teclas son suyas: en /resume renombra.
            if (
                !matchesKey(datos, TECLA_CAMBIOS) ||
                isKeyRelease(datos) ||
                !esEditor(componenteConFoco(tui))
            ) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                void abrir(ctx);
            }
            return { consume: true };
        });
    });

    function registrar() {
        pi.registerCommand("qode:changes", {
            description: textos().descripcion,
            handler: (_argumentos, ctx) => abrir(ctx),
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
