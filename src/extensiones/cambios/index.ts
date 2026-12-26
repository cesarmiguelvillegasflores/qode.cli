import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { EVENTO_EDITAR, EVENTO_GUARDADO, EVENTO_VER_CAMBIOS } from "../../comun/archivos.ts";
import type { AvisoEditar, AvisoGuardado, AvisoVerCambios } from "../../comun/archivos.ts";
import { TECLA_CAMBIOS } from "../../comun/atajos.ts";
import { leerArboles, leerEntero, sumar } from "../../comun/cambios.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { peticionesDe } from "../../comun/ediciones.ts";
import { editarArchivo } from "../../comun/editor/archivo.ts";
import { leer } from "../../comun/editor/disco.ts";
import { leerEditorPropio } from "../../comun/editorPropio.ts";
import { textos as textosDelEditor } from "../../comun/editor/textos.ts";
import { EVENTO_LAZYGIT, EVENTO_REPOSITORIO } from "../../comun/git.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { columnasReservadas } from "../../comun/lado.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../comun/tui.ts";
import { consultar } from "./consulta.ts";
import { Guia } from "./guia.ts";
import type { Anfitrion } from "./guia.ts";
import type { Elegible } from "./lista.ts";
import { Recuerdo } from "./recuerdo.ts";
import { crearRepositorio, sePuedeCrear } from "./repositorio.ts";
import { textos } from "./textos.ts";
import { Vista } from "./vista.ts";

// Fuera de la extensión, que pi vuelve a crear con cada sesión: dura lo que qode abierto.
const recuerdo = new Recuerdo();

// Lo que hay sin confirmar en git, con el diff de cada archivo: /qode:changes o
// Ctrl+R.
export function cambios(pi: ExtensionAPI) {
    let abierto = false;
    let contexto: ExtensionContext | undefined;
    let vista: Vista | undefined;
    // null en la vista abierta, y si ya saludó desde que se abrió qode.
    let guia: Guia | undefined;
    let saludado = false;

    async function abrir(ctx: ExtensionContext, ruta?: string) {
        if (abierto) {
            return;
        }
        abierto = true;
        try {
            await mostrar(ctx, ruta);
        } catch (error) {
            ctx.ui.notify(
                textos().fallo(escaparLinea(error instanceof Error ? error.message : String(error))),
                "error",
            );
        } finally {
            vista = undefined;
            abierto = false;
        }
    }

    // Sin git no hay con qué comparar. Se crea solo si el usuario lo elige.
    async function ofrecerRepositorio(ctx: ExtensionContext) {
        if (ctx.mode !== "tui" || !sePuedeCrear(ctx.cwd)) {
            return false;
        }
        const t = textos();
        const opciones = [t.crearRepo, t.noCrearRepo];
        const elegida = await ctx.ui.select(t.ofrecerRepo(escaparLinea(abreviarCarpeta(ctx.cwd))), opciones);
        if (elegida !== t.crearRepo) {
            return false;
        }
        if (!(await crearRepositorio(pi.exec.bind(pi), ctx.cwd))) {
            throw new Error(t.repoFallido);
        }
        pi.events.emit(EVENTO_REPOSITORIO, ctx.cwd);
        ctx.ui.notify(t.repoCreado, "info");
        return true;
    }

    // Con `ruta` (absoluta), directamente los cambios de ese archivo.
    async function mostrar(ctx: ExtensionContext, ruta?: string) {
        const ejecutar = pi.exec.bind(pi);
        let arboles = await leerArboles(ejecutar, ctx.cwd);
        if (!arboles && ruta === undefined && (await ofrecerRepositorio(ctx))) {
            arboles = await leerArboles(ejecutar, ctx.cwd);
        }
        const archivos = arboles?.flatMap(({ cambios }) => cambios.archivos) ?? [];
        const t = textos();
        const tieneCambios = arboles?.some(({ cambios }) =>
            cambios.archivos.some((archivo) => join(cambios.raiz, archivo.ruta) === ruta),
        );
        if (ruta !== undefined && !tieneCambios) {
            // Se confirmó mientras tanto: ya no hay cambios que enseñar.
            pi.events.emit(EVENTO_EDITAR, { ruta } satisfies AvisoEditar);
            return;
        }
        if (!arboles || archivos.length === 0) {
            ctx.ui.notify(arboles ? t.sinCambios : t.sinGit, "info");
            return;
        }
        if (ctx.mode !== "tui") {
            const { mas, menos } = sumar(archivos);
            ctx.ui.notify(t.resumen(archivos.length, mas, menos), "info");
            return;
        }
        const tuiActual = obtenerTui(ctx);
        const reserva = columnasReservadas();
        const abrirEditor = async (
            theme: Theme,
            redibujar: () => void,
            { archivo, ruta }: Elegible,
            linea: number | undefined,
            cerrar: () => void,
        ) => {
            const leido = await leer(ruta);
            if ("motivo" in leido) {
                return textos().noSeEdita(textosDelEditor().motivos[leido.motivo]);
            }
            return editarArchivo(leido, {
                ruta,
                visible: archivo.ruta,
                linea,
                theme,
                redibujar,
                cerrar,
                alGuardar: () => pi.events.emit(EVENTO_GUARDADO, { ruta } satisfies AvisoGuardado),
            });
        };
        guia = undefined;
        await ctx.ui.custom<void>(
            (tui, theme, _teclas, terminar) => {
                const editor = buscarContenedor(tui)?.children.find(esEditor);
                const redibujar = () => tui.requestRender();
                const crearGuia = (anfitrion: Anfitrion) =>
                    (guia = new Guia(
                        {
                            tui,
                            tema: () => ctx.ui.theme,
                            recuerdo,
                            saludar: !saludado,
                            alSaludar: () => (saludado = true),
                            consultar: (pedido, signal) => consultar(ctx, pedido, signal),
                            peticionesDe: (archivo) =>
                                peticionesDe(ctx.sessionManager.getBranch(), ctx.cwd, archivo),
                        },
                        anfitrion,
                    ));
                vista = new Vista({
                    // En una lección de la ayuda, null ya está en pantalla.
                    ...(reserva === 0 && { crearGuia }),
                    arboles,
                    inicial: ruta,
                    abrirEditor: (...pedido) => abrirEditor(theme, redibujar, ...pedido),
                    abrirEnElSuyo: ({ ruta }, linea) =>
                        pi.events.emit(EVENTO_EDITAR, {
                            ruta,
                            ...(linea !== undefined && { linea }),
                            enElSuyo: true,
                            avisar: (texto) => vista?.avisar(texto),
                        } satisfies AvisoEditar),
                    siempreEnElSuyo: () => leerEditorPropio().siempre,
                    releer: () => leerArboles(ejecutar, ctx.cwd),
                    leerDiff: ({ cambios, archivo }) => leerEntero(ejecutar, cambios, archivo),
                    colorear: (archivo, texto) => {
                        const lenguaje = getLanguageFromPath(archivo);
                        return lenguaje ? highlightCode(texto, lenguaje) : [];
                    },
                    copiar: (texto) => void copyToClipboard(texto).catch(() => {}),
                    theme,
                    filasTerminal: () => tui.terminal.rows,
                    borde: (texto) => editor?.borderColor?.(texto) ?? texto,
                    redibujar,
                    abrirLazygit: () => pi.events.emit(EVENTO_LAZYGIT, undefined),
                    cerrar: () => terminar(),
                });
                return vista;
            },
            {
                overlay: true,
                // Con la vista ya puesta, null queda delante.
                onHandle: () => guia?.aparecer(),
                overlayOptions: {
                    // A pantalla completa. Durante una lección de la ayuda, null va
                    // a su izquierda.
                    anchor: "top-right",
                    width: reserva === 0 ? "100%" : Math.max(1, tuiActual.terminal.columns - reserva),
                    visible: sinPreguntas(tuiActual),
                },
            },
        );
    }

    pi.events.on(EVENTO_VER_CAMBIOS, (datos) => {
        // Con un clic se puede pedir también durante una pregunta.
        if (contexto && sinPreguntas(obtenerTui(contexto))()) {
            void abrir(contexto, (datos as AvisoVerCambios).ruta);
        }
    });
    // Al volver de lazygit o del editor del usuario, por ejemplo.
    pi.events.on(EVENTO_REPOSITORIO, () => void vista?.releer());
    pi.on("session_shutdown", () => {
        contexto = undefined;
        guia?.cerrar();
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        contexto = ctx;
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
