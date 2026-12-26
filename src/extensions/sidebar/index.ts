import { basename } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey, parseKey } from "@earendil-works/pi-tui";
import type { Component, OverlayOptions, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { EVENTO_GUARDADO, EVENTO_VER_CAMBIOS } from "../../shared/files.ts";
import type { AvisoVerCambios } from "../../shared/files.ts";
import { TECLA_PANEL_CAMBIOS } from "../../shared/shortcuts.ts";
import { leerCambios } from "../../shared/changes.ts";
import { editadosPorIa } from "../../shared/edits.ts";
import { abreviarCarpeta } from "../../shared/folder.ts";
import { envolver } from "../../shared/wrap.ts";
import { EVENTO_LAZYGIT, EVENTO_REPOSITORIO, leerRama } from "../../shared/git.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { modeloReal } from "../../shared/model.ts";
import { modoActual } from "../../shared/mode.ts";
import { EVENTO_PROCESOS, EVENTO_VER_PROCESOS } from "../../shared/processes.ts";
import type { AvisoProcesos, AvisoVerProcesos, Proceso } from "../../shared/processes.ts";
import { EVENTO_VER_SESIONES, primerMensajeDe, tituloDeSesion } from "../../shared/session.ts";
import { EVENTO_TAREAS } from "../../shared/tasks.ts";
import type { AvisoTareas, Tarea } from "../../shared/tasks.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui } from "../../shared/tui.ts";
import { EVENTO_CHAT, EVENTO_ZONAS, claveDeZonas } from "../../shared/zones.ts";
import type { AvisoChat, AvisoZonas, Zona } from "../../shared/zones.ts";
import { ANCHO } from "./box.ts";
import { VER_CAMBIOS, listaDeCambios, reunir } from "./changes.ts";
import type { ArchivoVisto } from "./changes.ts";
import { COLUMNAS_MINIMAS, FILAS_MINIMAS, anchoAlLado, dibujarColumna, hayHueco } from "./column.ts";
import type { Accion, Columna, Contenido } from "./column.ts";
import type { Estado } from "./status.ts";
import type { Integracion } from "./integration.ts";
import { mover, vigente } from "./list.ts";
import { estadoDe, leerServidores } from "./mcp.ts";
import { leerPlugins } from "./plugins.ts";
import { textos } from "./texts.ts";

// Por si algo cambia desde fuera: el usuario edita, confirma o toca /mcp.
const CADA = 15_000;
// Un servidor MCP que se está conectando se mira más a menudo.
const CADA_CONEXION = 1000;
// Lo que se espera, al abrir, a los servidores que no dicen que se están
// conectando: los que declaran sus herramientas al modelo (`direct`).
const ARRANQUE = 30_000;

// La barra superior ocupa la primera fila, y otra libre los separa.
const FILA = 2;
// La columna libre entre la conversación y los paneles va en el overlay: si no,
// Pi alarga sobre ella el fondo de los mensajes, solo en las filas del overlay.
const MARGEN = 1;

// Una columna a la derecha, de la barra superior al final de la pantalla, con los
// paneles: STATS (proyecto, modelo, modo, sesión e integraciones), los cambios
// y, si hay, los procesos en segundo plano y los todos. Pi no tiene columnas: todo lo suyo, también el
// chat, se dibuja más estrecho y los paneles son un overlay en el hueco.
export function lateral(pi: ExtensionAPI) {
    let abierto = false;
    let tareas: readonly Tarea[] = [];
    let procesos: readonly Proceso[] = [];
    let redibujar = () => {};
    let deshacer = () => {};

    // Con el teclado en la lista de cambios, el archivo en el que está.
    let foco: Contenido["foco"];

    pi.events.on(EVENTO_CHAT, (datos) => {
        // En la portada solo están la barra y la tarjeta. Sale a la vez que el
        // chat, para que este ya aparezca con su ancho.
        abierto = (datos as AvisoChat).estado !== "portada";
        redibujar();
    });
    pi.events.on(EVENTO_TAREAS, (datos) => {
        tareas = (datos as AvisoTareas).tareas;
        redibujar();
    });
    pi.events.on(EVENTO_PROCESOS, (datos) => {
        procesos = (datos as AvisoProcesos).procesos;
        redibujar();
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        redibujar = () => tui.requestRender();
        const lector = leerDatos(ctx);
        const cabe = () => hayHueco(tui.terminal.columns, tui.terminal.rows);
        const seVe = () => abierto && cabe();
        const contenido = (): Contenido => ({
            estado: lector.leer(),
            tareas,
            procesos,
            archivos: lector.archivos(),
            foco,
        });

        const estrechar = (total: number) => (seVe() ? anchoAlLado(total, tui.terminal.columns) : total);
        // Todo lo que dibuja Pi: la conversación, lo que hace el agente, el chat
        // (o la pregunta que haya en su sitio) y el pie. Por fuera de las capas
        // de `chat`, que así ya recibe el ancho que queda.
        const capas = tui.children.flatMap((parte) => [
            envolver(parte, "render", (dibujar) => (total) => dibujar(estrechar(total))),
            envolver(parte, "handleMouse", (atender) => (evento: TuiMouseEvent) => {
                const width = estrechar(evento.width);
                return evento.x < width ? atender({ ...evento, width }) : undefined;
            }),
        ]);
        const elEditor = () => buscarContenedor(tui)?.children.find(esEditor);
        const enElChat = () => esEditor(componenteConFoco(tui));

        const soltar = () => {
            if (foco) {
                foco = undefined;
                columna.soltar(elEditor() ?? null);
            }
        };
        // El atajo o el comando de los cambios: toma el teclado, y otra vez lo suelta.
        alternarCambios = () => {
            if (!cabe()) {
                ctx.ui.notify(textos().noCabe(COLUMNAS_MINIMAS, FILAS_MINIMAS), "info");
            } else if (foco) {
                soltar();
            } else {
                foco = { opcion: undefined };
                columna.tomar();
                redibujar();
            }
        };
        const hacer = (accion: Accion) => {
            soltar();
            if (accion.tipo === "sesiones") {
                pi.events.emit(EVENTO_VER_SESIONES, undefined);
            } else if (accion.tipo === "lazygit") {
                pi.events.emit(EVENTO_LAZYGIT, undefined);
            } else if (accion.tipo === "procesos") {
                const { tipo: _tipo, ...aviso } = accion;
                pi.events.emit(EVENTO_VER_PROCESOS, aviso satisfies AvisoVerProcesos);
            } else {
                const aviso: AvisoVerCambios = accion.opcion === VER_CAMBIOS ? {} : { ruta: accion.opcion };
                pi.events.emit(EVENTO_VER_CAMBIOS, aviso);
            }
        };
        const columna = poner(tui, ctx, { seVe, contenido, alPulsar: hacer });

        // Con el teclado en los cambios. Lo que no es suyo vuelve al chat, para que
        // escribir o abrir un menú no exija salir antes.
        const enLaLista = (datos: string, { opcion }: NonNullable<typeof foco>) => {
            const lista = listaDeCambios(lector.archivos(), ctx.ui.theme);
            const teclas = getKeybindings();
            if (!seVe()) {
                soltar();
                return undefined;
            }
            const elegida = vigente(lista, opcion);
            const ir = (pasos: number) => {
                foco = { opcion: mover(lista, elegida, pasos) };
                redibujar();
            };
            if (teclas.matches(datos, "tui.select.cancel")) {
                soltar();
            } else if (teclas.matches(datos, "tui.select.up")) {
                ir(-1);
            } else if (teclas.matches(datos, "tui.select.down")) {
                ir(1);
            } else if (matchesKey(datos, "home")) {
                ir(-Infinity);
            } else if (matchesKey(datos, "end")) {
                ir(Infinity);
            } else if (teclas.matches(datos, "tui.select.confirm")) {
                if (elegida !== undefined && !isKeyRepeat(datos)) {
                    hacer({ tipo: "cambio", opcion: elegida });
                }
            } else {
                if (parseKey(datos) !== undefined || datos.startsWith("\x1b[200~")) {
                    soltar();
                }
                return undefined;
            }
            return { consume: true };
        };
        // Pi quita este oyente con la sesión.
        ctx.ui.onTerminalInput((datos) => {
            if (isKeyRelease(datos)) {
                return undefined;
            }
            // Una pregunta de permiso, por ejemplo, se queda con el teclado.
            if (foco && !columna.enfocada()) {
                foco = undefined;
            }
            // En los menús las teclas son suyas. En la portada, `chat` lo abre
            // antes con cualquier tecla.
            if (!abierto || (!foco && !enElChat())) {
                return undefined;
            }
            if (!matchesKey(datos, TECLA_PANEL_CAMBIOS)) {
                return foco && enLaLista(datos, foco);
            }
            if (!isKeyRepeat(datos)) {
                alternarCambios();
            }
            return { consume: true };
        });
        deshacer = () => {
            capas.forEach((quitar) => quitar());
            foco = undefined;
            columna.quitar();
            lector.detener();
        };
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
        redibujar = () => {};
        alternarCambios = () => {};
    });

    let alternarCambios = () => {};
    function registrar() {
        pi.registerCommand("qode:changes-panel", {
            description: textos().elegirCambio,
            handler: async () => alternarCambios(),
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    function poner(
        tui: TUI,
        ctx: ExtensionContext,
        { seVe, contenido, alPulsar }: {
            seVe: () => boolean;
            contenido: () => Contenido;
            alPulsar: (accion: Accion) => void;
        },
    ) {
        let columna: Columna = { lineas: [], zonas: [], botones: [] };
        let zonasAvisadas = "";

        const avisarZonas = (zonas: Zona[]) => {
            const clave = claveDeZonas(zonas);
            if (clave !== zonasAvisadas) {
                zonasAvisadas = clave;
                pi.events.emit(EVENTO_ZONAS, { origen: "lateral", zonas } satisfies AvisoZonas);
            }
        };
        const opciones: OverlayOptions = {
            anchor: "top-right",
            width: MARGEN + ANCHO,
            margin: { top: FILA, right: 1 },
            nonCapturing: true,
            visible: () => {
                const visible = seVe();
                if (!visible) {
                    avisarZonas([]);
                }
                return visible;
            },
        };
        const overlay = tui.showOverlay(
            {
                render() {
                    const { columns, rows } = tui.terminal;
                    const { theme } = ctx.ui;
                    // Con un menú delante, el editor sigue en el contenedor.
                    const editor = buscarContenedor(tui)?.children.find(esEditor);
                    columna = dibujarColumna(
                        contenido(),
                        rows - FILA,
                        theme,
                        (texto) => editor?.borderColor?.(texto) ?? theme.fg("border", texto),
                    );
                    const col = columns - ANCHO - 1;
                    avisarZonas(
                        columna.zonas.map((zona) => ({ ...zona, fila: zona.fila + FILA, col: zona.col + col })),
                    );
                    return columna.lineas.map((linea) => " ".repeat(MARGEN) + linea);
                },
                invalidate() {},
                // Lo que no atiende, como la rueda, llega a la conversación.
                handleMouse(evento) {
                    const x = evento.x - MARGEN;
                    const boton = columna.botones.find(
                        ({ fila, col, ancho, alto }) =>
                            evento.y >= fila &&
                            evento.y < fila + alto &&
                            x >= col &&
                            x < col + ancho,
                    );
                    if (
                        !boton ||
                        evento.button !== "left" ||
                        (evento.type !== "press" && evento.type !== "click")
                    ) {
                        return undefined;
                    }
                    if (evento.type === "click") {
                        alPulsar(boton.accion);
                    }
                    return { handled: true };
                },
            },
            opciones,
        );
        return {
            tomar: () => overlay.focus(),
            soltar: (target: Component | null) => overlay.unfocus({ target }),
            enfocada: () => overlay.isFocused(),
            quitar: () => {
                overlay.hide();
                avisarZonas([]);
            },
        };
    }

    // Lee en segundo plano lo que enseña el panel. El modelo y el modo se miran
    // al dibujar: quien los cambia ya redibuja la pantalla.
    function leerDatos(ctx: ExtensionContext) {
        const carpeta = abreviarCarpeta(ctx.cwd);
        // La raíz no tiene nombre.
        const proyecto = basename(ctx.cwd) || ctx.cwd;
        const ejecutar = pi.exec.bind(pi);
        const empezado = Date.now();
        let activo = true;
        let rama: string | undefined;
        let archivos: ArchivoVisto[] | undefined;
        let conGit = false;
        let servidores: string[] = [];
        let mcp: Integracion[] = [];
        const pendientes = new Set<string>();
        // No cambia una vez escrito.
        let primerMensaje: string | undefined;
        let plugins: Integracion[] = [];

        // Nunca dos veces a la vez: un aviso que llega durante una lectura la
        // repite al terminar.
        const deUnaEnUna = (leer: () => Promise<void>) => {
            let leyendo = false;
            let repetir = false;
            return async function leerOtra(): Promise<void> {
                if (leyendo) {
                    repetir = true;
                    return;
                }
                leyendo = true;
                try {
                    await leer();
                } catch {
                    // Se queda lo que se sabía.
                } finally {
                    leyendo = false;
                }
                if (activo) {
                    redibujar();
                    if (repetir) {
                        repetir = false;
                        await leerOtra();
                    }
                }
            };
        };

        const mirarGit = deUnaEnUna(async () => {
            const [nuevaRama, leidos] = await Promise.all([
                leerRama(ejecutar, ctx.cwd),
                leerCambios(ejecutar, ctx.cwd),
            ]);
            rama = nuevaRama;
            // Si git no responde a tiempo, se queda lo que se sabía.
            if (!leidos && conGit) {
                return;
            }
            conGit = leidos !== undefined;
            archivos = reunir(editadosPorIa(ctx.sessionManager.getBranch(), ctx.cwd), leidos, ctx.cwd);
        });

        const mirarConexiones = () => {
            const empezando = Date.now() - empezado < ARRANQUE;
            const nuevos = servidores.map((nombre): Integracion => {
                const estado = estadoDe(nombre, pi);
                if (estado === "conectando") {
                    pendientes.add(nombre);
                }
                // Si estuvo pendiente y ya no lo está, falló.
                const esperar = estado === "caida" && empezando && !pendientes.has(nombre);
                return { nombre, estado: esperar ? "conectando" : estado };
            });
            if (JSON.stringify(nuevos) !== JSON.stringify(mcp)) {
                mcp = nuevos;
                redibujar();
            }
        };
        const mirarIntegraciones = deUnaEnUna(async () => {
            const donde = { carpetaPi: getAgentDir(), proyecto: ctx.cwd, confiado: ctx.isProjectTrusted() };
            // Con --no-mcp no hay /mcp, y ningún servidor se conecta.
            const conMcp = pi.getCommands().some(({ name }) => name === "mcp");
            servidores = conMcp ? await leerServidores(donde, pi.getMcpServers()) : [];
            if (activo) {
                mirarConexiones();
                plugins = await leerPlugins(donde);
            }
        });

        const mirarTodo = () => {
            void mirarGit();
            void mirarIntegraciones();
        };
        mirarTodo();
        const relojes = [
            setInterval(mirarTodo, CADA),
            setInterval(() => {
                if (mcp.some(({ estado }) => estado === "conectando")) {
                    mirarConexiones();
                }
            }, CADA_CONEXION),
        ];
        // Que no impidan a qode terminar.
        relojes.forEach((reloj) => reloj.unref());
        releerGit = () => void mirarGit();

        return {
            leer: (): Estado => {
                const modelo = modeloReal(ctx);
                const { sessionManager } = ctx;
                primerMensaje ??= primerMensajeDe(sessionManager.getEntries());
                return {
                    proyecto,
                    carpeta,
                    rama,
                    modelo: modelo?.id,
                    nivel: modelo?.reasoning ? pi.getThinkingLevel() : undefined,
                    modo: modoActual(),
                    sesion: tituloDeSesion(sessionManager.getSessionName(), primerMensaje ?? ""),
                    mcp,
                    plugins,
                };
            },
            detener: () => {
                activo = false;
                relojes.forEach((reloj) => clearInterval(reloj));
                releerGit = () => {};
            },
            archivos: () => archivos,
        };
    }

    // Momentos en que pueden haber cambiado los archivos o la rama.
    let releerGit = () => {};
    pi.on("tool_result", () => releerGit());
    // Al acabar el turno, Pi ya apuntó en la sesión lo que editó el agente.
    pi.on("turn_end", () => releerGit());
    pi.on("agent_end", () => releerGit());
    pi.events.on(EVENTO_GUARDADO, () => releerGit());
    pi.events.on(EVENTO_REPOSITORIO, () => releerGit());
    pi.on("input", () => releerGit());

    // Al cambiar el nombre de la sesión.
    pi.on("session_info_changed", () => redibujar());
}
