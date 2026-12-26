import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_SESIONES } from "../../shared/shortcuts.ts";
import { ejecutar } from "../../shared/run.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { desplazamientoX } from "../../shared/side.ts";
import { EVENTO_VER_SESIONES, primerMensajeDe, tituloDeSesion } from "../../shared/session.ts";
import { escaparLinea } from "../../shared/text.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../shared/tui.ts";
import { transparentar } from "../../shared/transparency.ts";
import { resumir } from "./sessions.ts";
import type { Sesion } from "./sessions.ts";
import { textos } from "./texts.ts";
import { ANCHO_VISTA, Vista } from "./view.ts";
import type { Eleccion } from "./view.ts";

const COMANDO = "qode:sessions";
// Lo que recibe el comando para empezar una, en vez del id de otra.
const NUEVA = "new";

const motivoDe = (error: unknown) => escaparLinea(error instanceof Error ? error.message : String(error));

// Las sesiones del proyecto en un panel centrado, para abrir otra o cambiarles el
// nombre: /qode:sessions, Alt+R o un clic en la sesión del panel STATS.
export function sesiones(pi: ExtensionAPI) {
    let abierto = false;
    let contexto: ExtensionContext | undefined;

    async function abrir(ctx: ExtensionContext) {
        if (abierto) {
            return;
        }
        if (ctx.mode !== "tui") {
            ctx.ui.notify(textos().soloInteractivo, "warning");
            return;
        }
        abierto = true;
        let eleccion: Eleccion | undefined;
        try {
            eleccion = await elegir(ctx);
        } catch (error) {
            ctx.ui.notify(textos().fallo(motivoDe(error)), "error");
        } finally {
            abierto = false;
        }
        if (eleccion) {
            ir(ctx, eleccion);
        }
    }

    async function elegir(ctx: ExtensionContext) {
        const guardadas = await listar(ctx);
        const { sessionManager } = ctx;
        const ahora = Date.now();
        const nombre = sessionManager.getSessionName();
        const actual = {
            id: sessionManager.getSessionId(),
            ruta: sessionManager.getSessionFile() ?? "",
            ...(nombre !== undefined && { nombre }),
            primerMensaje: tituloDeSesion(undefined, primerMensajeDe(sessionManager.getEntries()) ?? ""),
        };
        const tuiActual = obtenerTui(ctx);
        // Fuera del borde del panel se ve la conversación.
        transparentar(tuiActual);
        return ctx.ui.custom<Eleccion | undefined>(
            (tui, theme, _teclas, terminar) => {
                const editor = buscarContenedor(tui)?.children.find(esEditor);
                return new Vista({
                    sesiones: resumir(guardadas, actual, ahora),
                    ahora,
                    alElegir: terminar,
                    renombrar: (sesion, nuevo) => renombrar(ctx, sesion, nuevo),
                    theme,
                    filasTerminal: () => tui.terminal.rows,
                    borde: (texto) => editor?.borderColor?.(texto) ?? texto,
                    cerrar: () => terminar(undefined),
                });
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: ANCHO_VISTA,
                    visible: sinPreguntas(tuiActual),
                    // Durante una lección de la ayuda, null va a su izquierda.
                    offsetX: desplazamientoX(ANCHO_VISTA, tuiActual.terminal.columns),
                },
            },
        );
    }

    function renombrar(ctx: ExtensionContext, sesion: Sesion, nombre: string) {
        try {
            if (sesion.actual) {
                pi.setSessionName(nombre);
            } else {
                // Como /resume.
                SessionManager.open(sesion.ruta).appendSessionInfo(nombre);
            }
            return true;
        } catch (error) {
            ctx.ui.notify(textos().renombrar.fallo(motivoDe(error)), "error");
            return false;
        }
    }

    function ir(ctx: ExtensionContext, eleccion: Eleccion) {
        if (eleccion.tipo === "todas") {
            const editor = buscarContenedor(obtenerTui(ctx))?.children.find(esEditor);
            if (editor) {
                void ejecutar(editor, "resume");
            }
        } else if (eleccion.tipo === "nueva" || !eleccion.sesion.actual) {
            // Pi solo deja cambiar de sesión desde un comando.
            const destino = eleccion.tipo === "nueva" ? NUEVA : eleccion.sesion.id;
            pi.sendUserMessage(`/${COMANDO} ${destino}`, { expandPromptTemplates: true });
        }
    }

    async function cambiarA(id: string, ctx: ExtensionCommandContext) {
        const t = textos();
        if (id === ctx.sessionManager.getSessionId()) {
            ctx.ui.notify(t.yaEsta, "info");
            return;
        }
        const destino = id === NUEVA ? undefined : (await listar(ctx)).find((una) => una.id === id);
        if (id !== NUEVA && !destino) {
            ctx.ui.notify(t.sinSesion(escaparLinea(id)), "warning");
            return;
        }
        await (destino ? ctx.switchSession(destino.path) : ctx.newSession());
    }

    // Pi detiene al agente al cambiar de sesión, sin avisar. Pasan por aquí el panel, /new,
    // /clear y /resume.
    pi.on("session_before_switch", async (_e, ctx) => {
        if (ctx.mode !== "tui" || ctx.isIdle()) {
            return undefined;
        }
        // Con `confirm`, las respuestas saldrían siempre en inglés.
        const { titulo, detalle, si, no } = textos().cambiando;
        if ((await ctx.ui.select(`${titulo}\n\n${detalle}`, [si, no])) === si) {
            return undefined;
        }
        // /new y /resume ya quitaron el indicador de que trabaja.
        ctx.ui.setWorkingVisible(true);
        return { cancel: true };
    });

    pi.events.on(EVENTO_VER_SESIONES, () => {
        // Con un clic se puede pedir también durante una pregunta.
        if (contexto && sinPreguntas(obtenerTui(contexto))()) {
            void abrir(contexto);
        }
    });
    pi.on("session_shutdown", () => {
        contexto = undefined;
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        contexto = ctx;
        const tui = obtenerTui(ctx);
        ctx.ui.onTerminalInput((datos) => {
            // En los menús las teclas son suyas.
            if (
                !matchesKey(datos, TECLA_SESIONES) ||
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
        pi.registerCommand(COMANDO, {
            description: textos().descripcion,
            handler: async (argumentos, ctx) => {
                const cual = argumentos.trim();
                await (cual === "" ? abrir(ctx) : cambiarA(cual, ctx));
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}

// Las de este proyecto, de la más reciente a la más antigua.
function listar({ cwd, sessionManager }: ExtensionContext) {
    // Con --no-session no hay carpeta: valen las guardadas de otras veces.
    return SessionManager.list(cwd, sessionManager.getSessionDir() || undefined);
}
