import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_EDITAR, EVENTO_GUARDADO } from "../../comun/archivos.ts";
import type { AvisoEditar, AvisoGuardado } from "../../comun/archivos.ts";
import { editarArchivo } from "../../comun/editor/archivo.ts";
import { leer } from "../../comun/editor/disco.ts";
import { textos } from "../../comun/editor/textos.ts";
import { leerEditorPropio } from "../../comun/editorPropio.ts";
import { desplazamientoX } from "../../comun/lado.ts";
import { rutaVisible } from "../../comun/rutas.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { transparentar } from "../../comun/transparencia.ts";
import { buscarContenedor, esEditor, obtenerTui, sinPreguntas } from "../../comun/tui.ts";
import { ANCHO_EDITOR, Panel } from "./panel.ts";
import { editorPropio } from "./propio.ts";

// Edita un archivo en un panel. Lo abre `cambios` con `EVENTO_EDITAR` cuando el
// archivo no tiene cambios; los que sí, los edita en su vista, salvo que el usuario
// quiera su editor (`propio.ts`). El editor de Pi no
// sirve: cambia los tabuladores y los finales de línea de lo que edita.
export function editor(pi: ExtensionAPI) {
    let contexto: ExtensionContext | undefined;
    let abierto = false;
    const abrirEnElSuyo = editorPropio(pi);
    // Los que guardó el usuario desde el último mensaje.
    const guardados = new Set<string>();

    pi.on("session_start", (_e, ctx) => {
        contexto = ctx.mode === "tui" ? ctx : undefined;
    });
    pi.on("session_shutdown", () => {
        contexto = undefined;
    });

    // También los guardados desde la vista de cambios.
    pi.events.on(EVENTO_GUARDADO, (datos) => {
        if (contexto) {
            guardados.add(rutaVisible((datos as AvisoGuardado).ruta, contexto.cwd));
        }
    });

    // El agente cree que los archivos siguen como los dejó.
    pi.on("before_agent_start", () => {
        if (guardados.size === 0) {
            return undefined;
        }
        const rutas = [...guardados].map((ruta) => `- ${JSON.stringify(ruta)}`).join("\n");
        guardados.clear();
        return {
            message: {
                customType: "qode-edited-files",
                content:
                    `The user edited these files by hand since your last turn. Read them again before you change them, and keep their edits:\n${rutas}`,
                display: false,
            },
        };
    });

    pi.events.on(EVENTO_EDITAR, (datos) => {
        const ctx = contexto;
        if (!ctx || abierto) {
            return;
        }
        abierto = true;
        const aviso = datos as AvisoEditar;
        (aviso.enElSuyo || leerEditorPropio().siempre ? abrirEnElSuyo : editar)(ctx, aviso)
            .catch((error: unknown) => {
                const mensaje = error instanceof Error ? error.message : String(error);
                ctx.ui.notify(textos().fallo(escaparLinea(mensaje)), "error");
            })
            .finally(() => {
                abierto = false;
            });
    });

    async function editar(ctx: ExtensionContext, { ruta, linea }: AvisoEditar) {
        const leido = await leer(ruta);
        const visible = rutaVisible(ruta, ctx.cwd);
        if ("motivo" in leido) {
            const t = textos();
            ctx.ui.notify(t.noSeAbre(escaparLinea(visible), t.motivos[leido.motivo]), "warning");
            return;
        }
        const tuiActual = obtenerTui(ctx);
        transparentar(tuiActual);
        let soltar = () => {};
        try {
            await ctx.ui.custom<void>(
                (tui, theme, _teclas, terminar) => {
                    const chat = buscarContenedor(tui)?.children.find(esEditor);
                    const abierto = editarArchivo(leido, {
                        ruta,
                        visible,
                        linea,
                        theme,
                        redibujar: () => tui.requestRender(),
                        cerrar: () => terminar(),
                        alGuardar: () => pi.events.emit(EVENTO_GUARDADO, { ruta } satisfies AvisoGuardado),
                    });
                    soltar = abierto.soltar;
                    return new Panel({
                        editor: abierto.editor,
                        filasTerminal: () => tui.terminal.rows,
                        borde: (texto) => chat?.borderColor?.(texto) ?? texto,
                    });
                },
                {
                    overlay: true,
                    overlayOptions: {
                        anchor: "center",
                        width: ANCHO_EDITOR,
                        visible: sinPreguntas(tuiActual),
                        // Durante una lección de la ayuda, null va a su izquierda.
                        offsetX: desplazamientoX(ANCHO_EDITOR, tuiActual.terminal.columns),
                    },
                },
            );
        } finally {
            soltar();
        }
    }
}
