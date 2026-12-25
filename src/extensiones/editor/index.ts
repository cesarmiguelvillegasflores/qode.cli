import { relative } from "node:path";
import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_EDITAR, EVENTO_GUARDADO } from "../../comun/archivos.ts";
import type { AvisoEditar, AvisoGuardado } from "../../comun/archivos.ts";
import { desplazamientoX } from "../../comun/lado.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { transparentar } from "../../comun/transparencia.ts";
import { buscarContenedor, esEditor, obtenerTui, sinPreguntas } from "../../comun/tui.ts";
import { guardar, leer } from "./disco.ts";
import { textos } from "./textos.ts";
import { ANCHO_EDITOR, Editor } from "./vista.ts";

// Cada cuánto se mira si el archivo cambió por fuera.
const CADA = 1500;

// Edita un archivo dentro de qode.cli. Lo abren otras extensiones con
// `EVENTO_EDITAR`: el panel Archivos y la vista de cambios. El editor de Pi no
// sirve: cambia los tabuladores y los finales de línea de lo que edita.
export function editor(pi: ExtensionAPI) {
    let contexto: ExtensionContext | undefined;
    let abierto = false;
    // Los que guardó el usuario desde el último mensaje.
    const guardados = new Set<string>();

    pi.on("session_start", (_e, ctx) => {
        contexto = ctx.mode === "tui" ? ctx : undefined;
    });
    pi.on("session_shutdown", () => {
        contexto = undefined;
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
        editar(ctx, datos as AvisoEditar)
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
        const relativa = relative(ctx.cwd, ruta);
        const visible = relativa.startsWith("..") ? ruta : relativa;
        if ("motivo" in leido) {
            const t = textos();
            ctx.ui.notify(t.noSeAbre(escaparLinea(visible), t.motivos[leido.motivo]), "warning");
            return;
        }
        let { bytes } = leido;
        // Lo nuevo del disco pasa a ser lo que se está editando.
        const recargar = async () => {
            const nuevo = await leer(ruta);
            if ("motivo" in nuevo) {
                return undefined;
            }
            bytes = nuevo.bytes;
            return nuevo.contenido;
        };
        const lenguaje = getLanguageFromPath(ruta);
        const tuiActual = obtenerTui(ctx);
        transparentar(tuiActual);
        let vigilar: NodeJS.Timeout | undefined;
        let mostrado: Editor | undefined;
        try {
            await ctx.ui.custom<void>(
                (tui, theme, _teclas, terminar) => {
                    const chat = buscarContenedor(tui)?.children.find(esEditor);
                    const vista = new Editor({
                        ruta: visible,
                        contenido: leido.contenido,
                        linea,
                        guardar: async (contenido, forzar) => {
                            const resultado = await guardar(ruta, contenido, bytes, forzar);
                            if (resultado.tipo === "guardado") {
                                bytes = resultado.bytes;
                                guardados.add(visible);
                                pi.events.emit(EVENTO_GUARDADO, { ruta } satisfies AvisoGuardado);
                            }
                            return resultado;
                        },
                        recargar,
                        colorear: (texto) => (lenguaje ? highlightCode(texto, lenguaje) : []),
                        copiar: (texto) => void copyToClipboard(texto).catch(() => {}),
                        theme,
                        filasTerminal: () => tui.terminal.rows,
                        borde: (texto) => chat?.borderColor?.(texto) ?? texto,
                        redibujar: () => tui.requestRender(),
                        cerrar: () => terminar(),
                    });
                    mostrado = vista;
                    // Con cambios propios se avisa una vez, y al guardar se pregunta.
                    let avisado: Buffer | undefined;
                    let mirando = false;
                    vigilar = setInterval(async () => {
                        if (mirando) {
                            return;
                        }
                        mirando = true;
                        const conocidos = bytes;
                        const nuevo = await leer(ruta);
                        mirando = false;
                        // Mientras se leía pudo guardarse o recargarse.
                        if ("motivo" in nuevo || bytes !== conocidos || nuevo.bytes.equals(bytes) || avisado?.equals(nuevo.bytes)) {
                            return;
                        }
                        if (vista.modificado) {
                            avisado = nuevo.bytes;
                        } else {
                            bytes = nuevo.bytes;
                        }
                        vista.cambioFuera(nuevo.contenido);
                    }, CADA);
                    vigilar.unref();
                    return vista;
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
            clearInterval(vigilar);
            mostrado?.dispose();
        }
    }
}
