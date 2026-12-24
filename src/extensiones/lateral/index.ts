import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { leerCambios, sumar } from "../../comun/cambios.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { envolver } from "../../comun/envolver.ts";
import { leerRama } from "../../comun/git.ts";
import { EVENTO_LATERAL } from "../../comun/lateral.ts";
import type { AvisoLateral } from "../../comun/lateral.ts";
import { modeloReal } from "../../comun/modelo.ts";
import { modoActual } from "../../comun/modo.ts";
import { EVENTO_TAREAS } from "../../comun/tareas.ts";
import type { AvisoTareas, Tarea } from "../../comun/tareas.ts";
import { buscarContenedor, buscarDocumento, esEditor, filasBajoDocumento, obtenerTui } from "../../comun/tui.ts";
import { EVENTO_CHAT, EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoChat, AvisoZonas, Zona } from "../../comun/zonas.ts";
import { ANCHO } from "./caja.ts";
import { RESERVA, dibujarColumna, hayHueco } from "./columna.ts";
import type { Columna } from "./columna.ts";
import type { Estado } from "./estado.ts";
import type { Integracion } from "./integracion.ts";
import { estadoDe, leerServidores } from "./mcp.ts";
import { leerPlugins } from "./plugins.ts";

// Por si algo cambia desde fuera: el usuario edita, confirma o toca /mcp.
const CADA = 15_000;
// Un servidor MCP que se está conectando se mira más a menudo.
const CADA_CONEXION = 1000;
// Lo que se espera, al abrir, a los servidores que no dicen que se están
// conectando: los que declaran sus herramientas al modelo (`direct`).
const ARRANQUE = 30_000;

// La barra superior ocupa la primera fila, y otra libre los separa.
const FILA = 2;

// A la derecha de la conversación, dos paneles: el estado (proyecto, modelo,
// modo, cambios e integraciones) y los todos del plan. Pi no tiene columnas: la
// conversación se dibuja más estrecha y los paneles son un overlay en el hueco.
export function lateral(pi: ExtensionAPI) {
    let abierto = false;
    let tareas: readonly Tarea[] = [];
    let plegado = false;
    let redibujar = () => {};
    let deshacer = () => {};

    pi.events.on(EVENTO_CHAT, (datos) => {
        // En la portada solo están la barra y la tarjeta.
        abierto = (datos as AvisoChat).estado === "abierto";
        redibujar();
    });
    pi.events.on(EVENTO_TAREAS, (datos) => {
        tareas = (datos as AvisoTareas).tareas;
        redibujar();
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        const documento = buscarDocumento(tui);
        if (!documento) {
            return;
        }
        redibujar = () => tui.requestRender();
        const lector = leerDatos(ctx);
        const seVe = () => abierto && hayHueco(tui.terminal.columns, tui.terminal.rows);

        let avisado: boolean | undefined;
        const avisarVisible = (visible: boolean) => {
            if (visible !== avisado) {
                avisado = visible;
                pi.events.emit(EVENTO_LATERAL, { visible } satisfies AvisoLateral);
            }
        };
        const capas = [
            envolver(documento, "render", (dibujar) => (ancho) => {
                const visible = seVe();
                // Aquí, que se dibuja antes que la barra: cambian a la vez.
                avisarVisible(visible);
                return dibujar(visible ? ancho - RESERVA : ancho);
            }),
            envolver(documento, "handleMouse", (atender) => (evento: TuiMouseEvent) => {
                const ancho = seVe() ? evento.width - RESERVA : evento.width;
                return evento.x < ancho ? atender({ ...evento, width: ancho }) : undefined;
            }),
        ];
        const quitarPaneles = poner(tui, ctx, seVe, lector.leer);
        deshacer = () => {
            capas.forEach((quitar) => quitar());
            quitarPaneles();
            lector.detener();
            avisarVisible(false);
        };
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
        redibujar = () => {};
    });

    function poner(tui: TUI, ctx: ExtensionContext, seVe: () => boolean, leer: () => Estado) {
        let columna: Columna = { lineas: [], zonas: [] };
        let zonasAvisadas = "";

        const avisarZonas = (zonas: Zona[]) => {
            const clave = claveDeZonas(zonas);
            if (clave !== zonasAvisadas) {
                zonasAvisadas = clave;
                pi.events.emit(EVENTO_ZONAS, { origen: "lateral", zonas } satisfies AvisoZonas);
            }
        };
        const overlay = tui.showOverlay(
            {
                render() {
                    const { columns, rows } = tui.terminal;
                    const { theme } = ctx.ui;
                    // Con un menú delante, el editor sigue en el contenedor.
                    const editor = buscarContenedor(tui)?.children.find(esEditor);
                    columna = dibujarColumna(
                        { estado: leer(), tareas, plegado },
                        rows - FILA - filasBajoDocumento(tui, columns),
                        theme,
                        (texto) => editor?.borderColor?.(texto) ?? theme.fg("border", texto),
                    );
                    const col = columns - ANCHO - 1;
                    avisarZonas(
                        columna.zonas.map((zona) => ({ ...zona, fila: zona.fila + FILA, col: zona.col + col })),
                    );
                    return columna.lineas;
                },
                invalidate() {},
                // Lo que no atiende, como la rueda, llega a la conversación.
                handleMouse(evento) {
                    if (
                        evento.y !== columna.filaTodos ||
                        evento.button !== "left" ||
                        (evento.type !== "press" && evento.type !== "click")
                    ) {
                        return undefined;
                    }
                    if (evento.type === "click") {
                        plegado = !plegado;
                        tui.requestRender();
                    }
                    return { handled: true };
                },
            },
            {
                anchor: "top-right",
                width: ANCHO,
                margin: { top: FILA, right: 1 },
                nonCapturing: true,
                visible: () => {
                    const visible = seVe();
                    if (!visible) {
                        avisarZonas([]);
                    }
                    return visible;
                },
            },
        );
        return () => {
            overlay.hide();
            avisarZonas([]);
        };
    }

    // Lee en segundo plano lo que enseña el panel. El modelo y el modo se miran
    // al dibujar: quien los cambia ya redibuja la pantalla.
    function leerDatos(ctx: ExtensionContext) {
        const carpeta = abreviarCarpeta(ctx.cwd);
        const ejecutar = pi.exec.bind(pi);
        const empezado = Date.now();
        let activo = true;
        let rama: string | undefined;
        let cambios: Estado["cambios"];
        let servidores: string[] = [];
        let mcp: Integracion[] = [];
        const pendientes = new Set<string>();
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
            cambios = leidos && { archivos: leidos.archivos.length, ...sumar(leidos.archivos) };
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
                return {
                    carpeta,
                    rama,
                    modelo: modelo?.id,
                    nivel: modelo?.reasoning ? pi.getThinkingLevel() : undefined,
                    modo: modoActual(),
                    cambios,
                    mcp,
                    plugins,
                };
            },
            detener: () => {
                activo = false;
                relojes.forEach((reloj) => clearInterval(reloj));
                releerGit = () => {};
            },
        };
    }

    // Momentos en que pueden haber cambiado los archivos o la rama.
    let releerGit = () => {};
    pi.on("tool_result", () => releerGit());
    pi.on("agent_end", () => releerGit());
    pi.on("input", () => releerGit());
}
