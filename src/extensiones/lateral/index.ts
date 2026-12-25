import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { OverlayOptions, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { rutaDeAjustes } from "../../comun/ajustes.ts";
import { leerCambios, sumar } from "../../comun/cambios.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { envolver } from "../../comun/envolver.ts";
import { leerRama } from "../../comun/git.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { modeloReal } from "../../comun/modelo.ts";
import { modoActual } from "../../comun/modo.ts";
import { trazoDe } from "../../comun/null/tamano.ts";
import { EVENTO_TAREAS } from "../../comun/tareas.ts";
import type { AvisoTareas, Tarea } from "../../comun/tareas.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { EVENTO_CHAT, EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoChat, AvisoZonas, Zona } from "../../comun/zonas.ts";
import { guardarContraidos, leerContraidos } from "./ajuste.ts";
import { COLUMNAS_MINIMAS, FILAS_MINIMAS, anchoAlLado, anchoDeColumna, dibujarColumna, hayHueco } from "./columna.ts";
import type { Columna } from "./columna.ts";
import type { Estado } from "./estado.ts";
import type { Integracion } from "./integracion.ts";
import { estadoDe, leerServidores } from "./mcp.ts";
import { COMANDOS, PANELES, TECLAS } from "./paneles.ts";
import type { Contraidos, Panel } from "./paneles.ts";
import { leerPlugins } from "./plugins.ts";
import { textos } from "./textos.ts";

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

// undefined hasta que se leen de qode.json.
let contraidos: Contraidos | undefined;

// Una columna a la derecha, de la barra superior al final de la pantalla, con dos
// paneles: el estado (proyecto, modelo, modo, cambios e integraciones) y los todos
// del plan. Pi no tiene columnas: todo lo suyo, también el chat, se dibuja más
// estrecho y los paneles son un overlay en el hueco. Los contraídos quedan en una
// barra con su icono, en el borde derecho.
export function lateral(pi: ExtensionAPI) {
    let abierto = false;
    let tareas: readonly Tarea[] = [];
    let redibujar = () => {};
    let deshacer = () => {};
    // Todo el proceso comparte los contraídos: pi ejecuta esta función otra vez
    // en cada sesión, y si no se pudieron guardar tienen que durar igual.
    const queContraidos = () => (contraidos ??= leerContraidos(rutaDeAjustes()));

    function alternar(panel: Panel, ctx: ExtensionContext, cabe: boolean) {
        const t = textos();
        if (!cabe) {
            ctx.ui.notify(t.noCabe(COLUMNAS_MINIMAS, FILAS_MINIMAS), "info");
            return;
        }
        if (panel === "todos" && tareas.length === 0) {
            ctx.ui.notify(t.sinTodos, "info");
            return;
        }
        const nuevos = new Set(queContraidos());
        if (!nuevos.delete(panel)) {
            nuevos.add(panel);
        }
        contraidos = nuevos;
        redibujar();
        try {
            guardarContraidos(rutaDeAjustes(), nuevos);
        } catch (error) {
            const motivo = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(t.sinGuardar(escaparLinea(motivo)), "warning");
        }
    }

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

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        redibujar = () => tui.requestRender();
        const lector = leerDatos(ctx);
        const cabe = () => hayHueco(tui.terminal.columns, tui.terminal.rows);
        const seVe = () => abierto && cabe();
        const ancho = () => anchoDeColumna(tareas.length > 0, queContraidos());

        const estrechar = (total: number) =>
            seVe() ? anchoAlLado(total, tui.terminal.columns, ancho()) : total;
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
        const pulsar = (panel: Panel) => alternar(panel, ctx, cabe());
        const quitarPaneles = poner(tui, ctx, { seVe, ancho, pulsar, leer: lector.leer });
        // Pi quita este oyente con la sesión.
        ctx.ui.onTerminalInput((datos) => {
            const panel = PANELES.find((uno) => matchesKey(datos, TECLAS[uno]));
            // En los menús y en la portada las teclas no son de los paneles.
            if (!panel || !abierto || isKeyRelease(datos) || !esEditor(componenteConFoco(tui))) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                pulsar(panel);
            }
            return { consume: true };
        });
        pulsarPanel = pulsar;
        deshacer = () => {
            capas.forEach((quitar) => quitar());
            quitarPaneles();
            lector.detener();
        };
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
        redibujar = () => {};
        pulsarPanel = () => {};
    });

    let pulsarPanel = (_panel: Panel) => {};
    function registrar() {
        for (const panel of PANELES) {
            pi.registerCommand(COMANDOS[panel], {
                description: textos().descripciones[panel],
                handler: async () => pulsarPanel(panel),
            });
        }
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    function poner(
        tui: TUI,
        ctx: ExtensionContext,
        { seVe, ancho, pulsar, leer }: {
            seVe: () => boolean;
            ancho: () => number;
            pulsar: (panel: Panel) => void;
            leer: () => Estado;
        },
    ) {
        const trazo = trazoDe(process.env);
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
            margin: { top: FILA, right: 1 },
            nonCapturing: true,
            visible: () => {
                const visible = seVe();
                if (visible) {
                    // Pi lee las opciones después de esto, en cada fotograma.
                    opciones.width = MARGEN + ancho();
                } else {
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
                        { estado: leer(), tareas, contraidos: queContraidos() },
                        rows - FILA,
                        trazo,
                        theme,
                        (texto) => editor?.borderColor?.(texto) ?? theme.fg("border", texto),
                    );
                    const col = columns - ancho() - 1;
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
                        pulsar(boton.panel);
                    }
                    return { handled: true };
                },
            },
            opciones,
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
