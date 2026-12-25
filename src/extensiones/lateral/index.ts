import { SessionManager, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey, parseKey } from "@earendil-works/pi-tui";
import type { Component, OverlayOptions, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { rutaDeAjustes } from "../../comun/ajustes.ts";
import { EVENTO_GUARDADO, EVENTO_VER_CAMBIOS } from "../../comun/archivos.ts";
import type { AvisoVerCambios } from "../../comun/archivos.ts";
import { leerCambios, sumar } from "../../comun/cambios.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { ejecutar } from "../../comun/ejecutar.ts";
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
import { VER_CAMBIOS, editadosPorIa, reunir } from "./archivos.ts";
import type { ArchivoVisto } from "./archivos.ts";
import { COLUMNAS_MINIMAS, FILAS_MINIMAS, anchoAlLado, anchoDeColumna, dibujarColumna, disponer, hayHueco, listaDe } from "./columna.ts";
import type { Boton, Columna, Contenido, Disposicion } from "./columna.ts";
import type { Estado } from "./estado.ts";
import type { Integracion } from "./integracion.ts";
import { mover, vigente } from "./lista.ts";
import { estadoDe, leerServidores } from "./mcp.ts";
import { COMANDOS, CON_LISTA, PANELES, TECLAS } from "./paneles.ts";
import type { Contraidos, Panel } from "./paneles.ts";
import { leerPlugins } from "./plugins.ts";
import { NUEVA, VER_TODAS, resumir } from "./sesiones.ts";
import type { Sesion } from "./sesiones.ts";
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
let preferido: Panel | undefined;
// Las últimas que se leyeron, para enseñarlas ya al cambiar de sesión.
let sesiones: { carpeta: string; lista: readonly Sesion[] } | undefined;

// Una columna a la derecha, de la barra superior al final de la pantalla, con los
// paneles: el estado (proyecto, modelo, modo, cambios e integraciones), los todos
// del plan, los archivos cambiados y las sesiones del proyecto. Pi no tiene
// columnas: todo lo suyo, también el chat, se dibuja más estrecho y los paneles son
// un overlay en el hueco. Los contraídos quedan en una barra con su icono, en el
// borde derecho.
export function lateral(pi: ExtensionAPI) {
    let abierto = false;
    let tareas: readonly Tarea[] = [];
    let redibujar = () => {};
    let deshacer = () => {};
    // Todo el proceso comparte los contraídos: pi ejecuta esta función otra vez
    // en cada sesión, y si no se pudieron guardar tienen que durar igual.
    const queContraidos = () => (contraidos ??= leerContraidos(rutaDeAjustes()));

    // El panel que tiene el teclado y la opción en la que está.
    let foco: Contenido["foco"];

    function guardar(ctx: ExtensionContext, nuevos: Contraidos) {
        contraidos = nuevos;
        redibujar();
        try {
            guardarContraidos(rutaDeAjustes(), nuevos);
        } catch (error) {
            const motivo = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(textos().sinGuardar(escaparLinea(motivo)), "warning");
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
        const contenido = (): Contenido => ({
            estado: lector.leer(),
            tareas,
            archivos: lector.archivos(),
            sesiones: sesiones?.carpeta === ctx.cwd ? sesiones.lista : undefined,
            contraidos: queContraidos(),
            preferido,
            foco,
            ahora: Date.now(),
        });
        const disposicion = () => disponer(contenido(), tui.terminal.rows - FILA, ctx.ui.theme);
        const ancho = () => anchoDeColumna(disposicion());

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
        const elEditor = () => buscarContenedor(tui)?.children.find(esEditor);
        const enElChat = () => esEditor(componenteConFoco(tui));

        const soltar = () => {
            if (foco) {
                foco = undefined;
                columna.soltar(elEditor() ?? null);
            }
        };
        const tomar = (panel: Panel) => {
            // En la sesión actual, para que un Enter de más no cree otra. En los
            // archivos, el primero.
            foco = { panel, opcion: panel === "sesiones" ? ctx.sessionManager.getSessionId() : undefined };
            columna.tomar();
            redibujar();
        };
        // Contrae el panel si está a la vista. Si no, lo despliega y le da
        // prioridad, por si no caben todos.
        const alternar = (panel: Panel) => {
            const nuevos = new Set(queContraidos());
            if (disposicion().altos.has(panel)) {
                if (foco?.panel === panel) {
                    soltar();
                }
                nuevos.add(panel);
            } else {
                nuevos.delete(panel);
                preferido = panel;
            }
            guardar(ctx, nuevos);
            lector.mirarSesiones();
        };
        const noCabe = () => ctx.ui.notify(textos().noCabe(COLUMNAS_MINIMAS, FILAS_MINIMAS), "info");
        // El atajo o el comando de un panel. Los que tienen una lista pasan por
        // tres estados: contraído, con el teclado y, otra vez, contraído.
        const pulsar = (panel: Panel) => {
            if (!cabe()) {
                noCabe();
            } else if (!CON_LISTA.has(panel)) {
                alternar(panel);
            } else if (foco?.panel === panel) {
                alternar(panel);
            } else {
                if (!disposicion().altos.has(panel)) {
                    alternar(panel);
                }
                tomar(panel);
            }
        };
        const verTodas = () => {
            const editor = elEditor();
            if (editor) {
                void ejecutar(editor, "resume");
            }
        };
        const elegir = (panel: Panel, opcion: string) => {
            soltar();
            if (panel === "archivos") {
                const aviso: AvisoVerCambios = opcion === VER_CAMBIOS ? {} : { ruta: opcion };
                pi.events.emit(EVENTO_VER_CAMBIOS, aviso);
            } else if (opcion === VER_TODAS) {
                verTodas();
            } else {
                // Pi solo deja cambiar de sesión desde un comando.
                pi.sendUserMessage(`/${COMANDOS.sesiones} ${opcion}`, { expandPromptTemplates: true });
            }
        };
        const columna = poner(tui, ctx, {
            seVe,
            contenido,
            disposicion,
            alPulsar: ({ panel, opcion }) => (opcion === undefined ? alternar(panel) : elegir(panel, opcion)),
        });

        // Con el teclado en una lista. Lo que no es suyo vuelve al chat, para que
        // escribir o abrir un menú no exija salir antes.
        const enLaLista = (datos: string, { panel, opcion }: NonNullable<typeof foco>) => {
            const lista = listaDe(panel, contenido(), ctx.ui.theme);
            const teclas = getKeybindings();
            if (!lista || !seVe() || !disposicion().altos.has(panel)) {
                soltar();
                return undefined;
            }
            const elegida = vigente(lista, opcion);
            const ir = (pasos: number) => {
                foco = { panel, opcion: mover(lista, elegida, pasos) };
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
                    elegir(panel, elegida);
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
            const panel = PANELES.find((uno) => matchesKey(datos, TECLAS[uno]));
            if (!panel) {
                return foco && enLaLista(datos, foco);
            }
            if (isKeyRepeat(datos)) {
                return { consume: true };
            }
            pulsar(panel);
            return { consume: true };
        });
        pulsarPanel = pulsar;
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
        pulsarPanel = () => {};
    });

    let pulsarPanel = (_panel: Panel) => {};
    function registrar() {
        for (const panel of PANELES) {
            pi.registerCommand(COMANDOS[panel], {
                description: textos().descripciones[panel],
                handler: async (argumentos, ctx) => {
                    const cual = argumentos.trim();
                    if (panel === "sesiones" && cual !== "") {
                        await cambiarDeSesion(cual, ctx);
                    } else {
                        pulsarPanel(panel);
                    }
                },
            });
        }
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    async function cambiarDeSesion(id: string, ctx: ExtensionCommandContext) {
        const t = textos();
        const destino = id === NUEVA ? undefined : (await listarSesiones(ctx)).find((una) => una.id === id);
        if (id !== NUEVA && !destino) {
            ctx.ui.notify(t.sinSesion(escaparLinea(id)), "warning");
            return;
        }
        if (id === ctx.sessionManager.getSessionId()) {
            ctx.ui.notify(t.yaEsta, "info");
            return;
        }
        // Pi detiene al agente al cambiar.
        if (!ctx.isIdle() && !(await ctx.ui.confirm(t.cambiando.titulo, t.cambiando.detalle))) {
            return;
        }
        await (destino ? ctx.switchSession(destino.path) : ctx.newSession());
    }

    function poner(
        tui: TUI,
        ctx: ExtensionContext,
        { seVe, contenido, disposicion, alPulsar }: {
            seVe: () => boolean;
            contenido: () => Contenido;
            disposicion: () => Disposicion;
            alPulsar: (boton: Boton) => void;
        },
    ) {
        const ancho = () => anchoDeColumna(disposicion());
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
                        contenido(),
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
                        alPulsar(boton);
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
        const ejecutar = pi.exec.bind(pi);
        const empezado = Date.now();
        let activo = true;
        let rama: string | undefined;
        let cambios: Estado["cambios"];
        let archivos: ArchivoVisto[] | undefined;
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

        // Pi lee entero cada archivo de sesión: solo con el panel a la vista.
        const mirarSesiones = deUnaEnUna(async () => {
            const lista = resumir(await listarSesiones(ctx), ctx.sessionManager.getSessionId());
            if (activo) {
                sesiones = { carpeta: ctx.cwd, lista };
            }
        });
        releerSesiones = () => {
            if (!queContraidos().has("sesiones")) {
                void mirarSesiones();
            }
        };
        releerSesiones();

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
                releerSesiones = () => {};
            },
            archivos: () => archivos,
            mirarSesiones: () => releerSesiones(),
        };
    }

    // Momentos en que pueden haber cambiado los archivos o la rama.
    let releerGit = () => {};
    pi.on("tool_result", () => releerGit());
    // Al acabar el turno, Pi ya apuntó en la sesión lo que editó el agente.
    pi.on("turn_end", () => releerGit());
    pi.on("agent_end", () => releerGit());
    pi.events.on(EVENTO_GUARDADO, () => releerGit());
    pi.on("input", () => releerGit());

    // Pi guarda una sesión nueva con la primera respuesta.
    let releerSesiones = () => {};
    pi.on("agent_end", () => releerSesiones());
    pi.on("session_info_changed", () => releerSesiones());
}

// Las de este proyecto, de la más reciente a la más antigua.
function listarSesiones({ cwd, sessionManager }: ExtensionContext) {
    // Con --no-session no hay carpeta: valen las guardadas de otras veces.
    return SessionManager.list(cwd, sessionManager.getSessionDir() || undefined);
}
