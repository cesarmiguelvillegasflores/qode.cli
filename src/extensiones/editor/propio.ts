import { statSync, unwatchFile, watchFile } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter } from "@earendil-works/pi-tui";
import { EVENTO_GUARDADO } from "../../comun/archivos.ts";
import type { AvisoEditar, AvisoGuardado } from "../../comun/archivos.ts";
import { guardarEditorPropio, leerEditorPropio } from "../../comun/editorPropio.ts";
import type { EditorPropio } from "../../comun/editorPropio.ts";
import type { Elemento } from "../../comun/filas.ts";
import { EVENTO_REPOSITORIO } from "../../comun/git.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { desplazamientoX } from "../../comun/lado.ts";
import { ANCHO_MENU, Menu } from "../../comun/menu.ts";
import { rutaVisible } from "../../comun/rutas.ts";
import { abrirVentana, prestarTerminal } from "../../comun/terminal.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { transparentar } from "../../comun/transparencia.ts";
import { buscarContenedor, esEditor, obtenerTui, sinPreguntas } from "../../comun/tui.ts";
import { delSistema, esteEquipo, instalado, instalados } from "./catalogo.ts";
import type { Editor } from "./catalogo.ts";
import { escribirSinVolcar } from "./escribir.ts";
import { escribirEnElElegido } from "./mensaje.ts";
import { textos } from "./textos.ts";

const CADA = 1000;

interface Fila extends Elemento {
    // Sin él, el del sistema.
    editor?: Editor;
    siempre?: boolean;
}

/**
 * El editor del usuario: /editor lo elige, y la función que devuelve abre con él un
 * archivo. Uno de terminal la ocupa hasta que se cierra; uno con ventana se abre aparte.
 */
export function editorPropio(pi: ExtensionAPI) {
    escribirEnElElegido();
    escribirSinVolcar();
    // Abiertos en una ventana: no se sabe cuándo se guardan.
    const vigilados = new Set<string>();

    const elDelSistema = () => delSistema(esteEquipo(), pi.getSettings().externalEditor);
    // Si se desinstaló el elegido, el del sistema.
    const elegido = () => instalado(leerEditorPropio().id, esteEquipo()) ?? elDelSistema();

    async function abrir(ctx: ExtensionContext, { ruta, linea = 1, avisar }: AvisoEditar) {
        const t = textos();
        const decir = (texto: string, tipo: "info" | "warning" | "error") =>
            avisar ? avisar(texto) : ctx.ui.notify(texto, tipo);
        const editor = elegido();
        if (!editor) {
            decir(t.ninguno, "warning");
            return;
        }
        const antes = marcaDe(ruta);
        if (antes === undefined) {
            decir(t.noEsta(escaparLinea(rutaVisible(ruta, ctx.cwd))), "warning");
            return;
        }
        const programa = { programa: editor.programa, args: editor.args(ruta, linea), carpeta: ctx.cwd };
        const nombre = escaparLinea(editor.nombre);
        const avisarFallo = (fallo: string | undefined) => {
            if (fallo !== undefined) {
                decir(t.fallo(nombre, escaparLinea(fallo)), "error");
            }
        };
        if (editor.ventana) {
            vigilar(ruta, ctx.cwd);
            decir(t.enVentana(nombre), "info");
            // Algunos no acaban hasta que se cierra la ventana.
            void abrirVentana(programa).then(avisarFallo);
            return;
        }
        const fallo = await prestarTerminal(obtenerTui(ctx), programa);
        if (marcaDe(ruta) !== antes) {
            pi.events.emit(EVENTO_GUARDADO, { ruta } satisfies AvisoGuardado);
        }
        // Desde él se puede tocar cualquier otro archivo.
        pi.events.emit(EVENTO_REPOSITORIO, ctx.cwd);
        avisarFallo(fallo);
    }

    function vigilar(ruta: string, carpeta: string) {
        if (!vigilados.has(ruta)) {
            vigilados.add(ruta);
            watchFile(ruta, { interval: CADA, persistent: false }, () => pi.events.emit(EVENTO_REPOSITORIO, carpeta));
        }
    }
    pi.on("session_shutdown", () => {
        vigilados.forEach((ruta) => unwatchFile(ruta));
        vigilados.clear();
    });

    function guardar(ctx: ExtensionContext, nuevo: EditorPropio) {
        try {
            guardarEditorPropio(nuevo);
            return true;
        } catch (error) {
            ctx.ui.notify(textos().sinGuardar(escaparLinea(error instanceof Error ? error.message : String(error))), "warning");
            return false;
        }
    }

    function usar(ctx: ExtensionContext, editor: Editor | undefined) {
        const { siempre } = leerEditorPropio();
        const nombre = (editor ?? elDelSistema())?.nombre;
        if (guardar(ctx, { ...(editor?.id !== undefined && { id: editor.id }), siempre }) && nombre !== undefined) {
            ctx.ui.notify(textos().elegido(escaparLinea(nombre)), "info");
        }
    }

    async function elegir(ctx: ExtensionContext) {
        const tuiActual = obtenerTui(ctx);
        transparentar(tuiActual);
        const opciones = instalados(esteEquipo());
        const sistema = elDelSistema();
        const fila = await ctx.ui.custom<Fila | undefined>(
            (tui, theme, _teclas, terminar) => {
                const chat = buscarContenedor(tui)?.children.find(esEditor);
                const menu: Menu<Fila> = new Menu<Fila>({
                    id: "editores",
                    elementos: crearFilas(opciones, sistema),
                    filtrar: (filas, busqueda) =>
                        busqueda.trim() === "" ? filas : fuzzyFilter(filas, busqueda, ({ titulo }) => titulo),
                    teclasDe: () => [],
                    alLado: ({ editor, siempre }) => {
                        const { id, siempre: activo } = leerEditorPropio();
                        if (siempre) {
                            const t = textos();
                            return activo ? theme.fg("success", t.si) : theme.fg("muted", t.no);
                        }
                        return editor?.id === id ? theme.fg("success", "✓") : "";
                    },
                    textos: textos().menu,
                    atajos: [],
                    theme,
                    filasTerminal: () => tui.terminal.rows,
                    borde: (texto) => chat?.borderColor?.(texto) ?? texto,
                    alElegir: (fila) => {
                        if (fila.siempre) {
                            const actual = leerEditorPropio();
                            guardar(ctx, { ...actual, siempre: !actual.siempre });
                            tui.requestRender();
                        } else {
                            terminar(fila);
                        }
                    },
                    cerrar: () => terminar(undefined),
                });
                return menu;
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: ANCHO_MENU,
                    visible: sinPreguntas(tuiActual),
                    // Durante una lección de la ayuda, null va a su izquierda.
                    offsetX: desplazamientoX(ANCHO_MENU, tuiActual.terminal.columns),
                },
            },
        );
        if (fila) {
            usar(ctx, fila.editor);
        }
    }

    function registrar() {
        pi.registerCommand("editor", {
            description: textos().descripcion,
            handler: async (argumentos, ctx) => {
                const id = argumentos.trim();
                if (id === "") {
                    if (ctx.mode === "tui") {
                        await elegir(ctx);
                    }
                    return;
                }
                const editor = instalado(id, esteEquipo());
                if (editor) {
                    usar(ctx, editor);
                } else {
                    const validos = instalados(esteEquipo()).map((uno) => uno.id).join(", ");
                    ctx.ui.notify(textos().desconocido(escaparLinea(id), validos), "error");
                }
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    return abrir;
}

function crearFilas(opciones: readonly Editor[], sistema: Editor | undefined): Fila[] {
    const t = textos();
    return [
        { grupo: t.grupos.editores, titulo: t.sistema, ...(sistema && { detalle: escaparLinea(sistema.nombre) }) },
        ...opciones.map((editor): Fila => ({
            grupo: t.grupos.editores,
            titulo: editor.nombre,
            detalle: editor.programa,
            editor,
        })),
        { grupo: t.grupos.modo, titulo: t.siempre, detalle: t.detalleSiempre, siempre: true },
    ];
}

// Cambia al guardarlo. undefined si no está.
function marcaDe(ruta: string) {
    try {
        const { mtimeMs, size, ino } = statSync(ruta);
        return `${mtimeMs} ${size} ${ino}`;
    } catch {
        return undefined;
    }
}
