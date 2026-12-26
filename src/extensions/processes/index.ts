import { join } from "node:path";
import { createLocalBashOperations, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_PROCESOS } from "../../shared/shortcuts.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { desplazamientoX } from "../../shared/side.ts";
import { EVENTO_PROCESOS, EVENTO_VER_PROCESOS } from "../../shared/processes.ts";
import type { AvisoProcesos, AvisoVerProcesos, Proceso } from "../../shared/processes.ts";
import { HERRAMIENTA_SEGUNDO_PLANO } from "../../shared/shell.ts";
import { transparentar } from "../../shared/transparency.ts";
import { buscarContenedor, componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../shared/tui.ts";
import { pausar, reanudar, terminar } from "./control.ts";
import { Entrega } from "./delivery.ts";
import { TIPO_AVISO, aviso, dibujarAviso, herramientaSegundoPlano } from "./tool.ts";
import { leerProcesos } from "./list.ts";
import { entornoDelUsuario, marcar } from "./marker.ts";
import { sistema } from "./platforms/index.ts";
import type { Sistema } from "./platforms/types.ts";
import { textos } from "./texts.ts";
import { Trabajos } from "./jobs.ts";
import { ANCHO_VISTA, Vista } from "./view.ts";
import type { Orden } from "./view.ts";

const CADA = 2000;

// Fuera de la función a propósito: con /new, /resume o /reload los trabajos siguen en
// marcha.
const trabajos = new Trabajos();

const HACER = { pausar, reanudar, terminar };
// Van al modelo, así que no se traducen.
const HECHO: Record<Orden, string> = { pausar: "paused", reanudar: "resumed", terminar: "ended" };

// Van al modelo, así que no se traducen. Sin ellas espera a un servidor que no acaba.
export const REGLA =
    "bash waits for the command to end, so run servers, watchers and anything else that keeps running in the " +
    "background, with its output in a file outside the project (npm run dev > /tmp/dev.log 2>&1 &), and read " +
    "that file to check that it started. The user sees what is running in a panel";
// La que va cuando está bash_background.
export const REGLA_TRABAJOS =
    `bash waits for the command to end. Use ${HERRAMIENTA_SEGUNDO_PLANO} instead for anything that takes long ` +
    "(a test suite, a build, waiting for CI) or keeps running (a server, a watcher): it returns at once and you " +
    "get a notice when it ends, so never sleep or poll to wait for it. Read its output file to check that a " +
    "server started. The user sees what is running in a panel";

// Lo que sigue en marcha después de que acabe su comando, como un servidor local, y los
// comandos que el agente lanza sin esperarlos. Los dibuja la extensión `lateral`, y aquí
// se administran: /qode:processes, Alt+S o un clic en su panel.
export function procesos(pi: ExtensionAPI) {
    let detener = () => {};
    // Devuelve si se pudo.
    let mirarYa = async () => false;
    let lista: readonly Proceso[] = [];
    let vista: Vista | undefined;
    let contexto: ExtensionContext | undefined;
    // Lo que el usuario hizo con ellos desde el último mensaje.
    const hechos = new Map<string, Orden>();
    let entrega: Entrega | undefined;

    pi.registerTool(herramientaSegundoPlano(pi, trabajos));
    pi.registerMessageRenderer(TIPO_AVISO, dibujarAviso);
    pi.on("agent_start", () => entrega?.empieza());
    pi.on("agent_settled", ({ aborted }) => entrega?.asienta(aborted === true));
    pi.on("message_start", ({ message }) => {
        if (message.role === "custom" && message.customType === TIPO_AVISO) {
            const id = (message.details as { id?: unknown } | undefined)?.id;
            if (typeof id === "number") {
                entrega?.llego(id);
            }
        }
    });

    pi.on("session_start", (_e, ctx) => {
        // Sin interfaz qode sale al responder, así que no habría a quién avisar. Y sin
        // el bash de Pi no se ofrece: no se ejecutan comandos, o los ejecuta otra
        // extensión a su manera, como en otra máquina o encerrados.
        const activas = pi.getActiveTools();
        const bash = pi.getAllTools().find(({ name }) => name === "bash");
        if (!ctx.hasUI || !activas.includes("bash") || bash?.sourceInfo.source !== "builtin") {
            pi.setActiveTools(activas.filter((nombre) => nombre !== HERRAMIENTA_SEGUNDO_PLANO));
        }
        const propia = new Entrega({
            enviar: (fin, despertar) =>
                pi.sendMessage(aviso(fin), { triggerTurn: despertar, deliverAs: "steer" }),
            ocioso: () => ctx.isIdle(),
        });
        entrega = propia;
        trabajos.escuchar((fin) => propia.entregar(fin));
        marcar(process.env, { qode: process.pid, proyecto: ctx.cwd });
        detener();
        lista = [];
        if (ctx.mode !== "tui") {
            return;
        }
        contexto = ctx;
        if (sistema) {
            ({ detener, mirarYa } = vigilar(ctx.cwd, sistema, (procesos) => {
                lista = procesos;
                pi.events.emit(EVENTO_PROCESOS, { procesos } satisfies AvisoProcesos);
                vista?.actualizar(procesos);
            }));
        }
        const tui = obtenerTui(ctx);
        ctx.ui.onTerminalInput((datos) => {
            // En los menús las teclas son suyas.
            if (!matchesKey(datos, TECLA_PROCESOS) || isKeyRelease(datos) || !esEditor(componenteConFoco(tui))) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                void abrir(ctx);
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", ({ reason }) => {
        detener();
        detener = () => {};
        contexto = undefined;
        entrega?.cerrar();
        entrega = undefined;
        trabajos.escuchar(undefined);
        if (reason === "quit") {
            trabajos.cerrar();
        } else if (reason !== "reload") {
            trabajos.olvidar();
        }
    });

    pi.on("user_bash", () => {
        // Con otro shell elegido en los ajustes, lo ejecuta Pi, que sabe abrirlo.
        if (!sistema || pi.getSettings().shellPath) {
            return undefined;
        }
        const local = createLocalBashOperations();
        return {
            operations: {
                exec: (comando, carpeta, opciones) =>
                    local.exec(comando, carpeta, {
                        ...opciones,
                        env: entornoDelUsuario(opciones.env ?? process.env, join(getAgentDir(), "bin")),
                    }),
            },
        };
    });

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        const { selectedTools, promptGuidelines } = systemPromptOptions;
        if (selectedTools.includes("bash")) {
            promptGuidelines.push(selectedTools.includes(HERRAMIENTA_SEGUNDO_PLANO) ? REGLA_TRABAJOS : REGLA);
        }
        if (hechos.size === 0) {
            return undefined;
        }
        // Si no, contaría con un servidor que ya no responde.
        const cuales = [...hechos].map(([comando, orden]) => `- ${JSON.stringify(comando)}: ${HECHO[orden]}`).join("\n");
        hechos.clear();
        return {
            message: {
                customType: "qode-processes",
                content: `The user managed these background processes since your last turn. Don't start them again unless asked:\n${cuales}`,
                display: false,
            },
        };
    });

    async function hacer(orden: Orden, proceso: Proceso) {
        const t = textos();
        // Antes de terminarlo, que su final puede llegar enseguida.
        const trabajo = orden === "terminar" ? proceso.trabajo : undefined;
        if (trabajo !== undefined) {
            trabajos.detener(trabajo);
        }
        const bien = sistema !== undefined && (await HACER[orden](proceso, sistema).catch(() => false));
        if (trabajo !== undefined) {
            // Su aviso ya dice que lo terminó el usuario.
            if (!bien) {
                trabajos.detener(trabajo, false);
            }
        } else if (bien && orden === "reanudar" && hechos.get(proceso.comando) === "pausar") {
            // Está como lo dejó el agente.
            hechos.delete(proceso.comando);
        } else if (bien) {
            hechos.set(proceso.comando, orden);
        }
        await mirarYa();
        return bien ? undefined : orden === "terminar" ? t.noTermina : t.noPudo;
    }

    async function abrir(ctx: ExtensionContext, pid?: number) {
        if (vista || ctx.mode !== "tui") {
            return;
        }
        if (lista.length === 0) {
            const sePudo = await mirarYa();
            if (lista.length === 0) {
                ctx.ui.notify(sePudo ? textos().ninguno : textos().noSePuedenVer, "info");
                return;
            }
            if (vista) {
                return;
            }
        }
        const tuiActual = obtenerTui(ctx);
        // Fuera del borde del panel se ve la conversación.
        transparentar(tuiActual);
        // El tiempo que llevan.
        const reloj = setInterval(() => tuiActual.requestRender(), 1000).unref();
        try {
            await ctx.ui.custom<void>(
                (tui, theme, _teclas, cerrar) => {
                    const editor = buscarContenedor(tui)?.children.find(esEditor);
                    vista = new Vista({
                        procesos: lista,
                        inicial: pid,
                        hacer,
                        theme,
                        filasTerminal: () => tui.terminal.rows,
                        borde: (texto) => editor?.borderColor?.(texto) ?? texto,
                        redibujar: () => tui.requestRender(),
                        cerrar: () => cerrar(),
                    });
                    return vista;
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
        } finally {
            clearInterval(reloj);
            vista = undefined;
        }
    }

    pi.events.on(EVENTO_VER_PROCESOS, (datos) => {
        // Con un clic se puede pedir también durante una pregunta.
        if (contexto && sinPreguntas(obtenerTui(contexto))()) {
            void abrir(contexto, (datos as AvisoVerProcesos).pid);
        }
    });

    function registrar() {
        pi.registerCommand("qode:processes", {
            description: textos().descripcion,
            handler: (_argumentos, ctx) => abrir(ctx),
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}

// Avisa solo cuando la lista cambia.
function vigilar(proyecto: string, sistema: Sistema, avisar: (lista: Proceso[]) => void) {
    let activo = true;
    let anterior = "";
    let reloj: NodeJS.Timeout | undefined;
    const leer = async () => {
        try {
            const lista = await leerProcesos(proyecto, sistema);
            const clave = JSON.stringify(lista.map(({ pid, comando, pausado }) => [pid, comando, pausado]));
            if (activo && clave !== anterior) {
                anterior = clave;
                avisar(lista);
            }
            return true;
        } catch {
            // Se queda lo que se sabía.
            return false;
        }
    };
    const mirar = async () => {
        await leer();
        if (activo) {
            // Que no impida a qode terminar.
            reloj = setTimeout(mirar, CADA).unref();
        }
    };
    void mirar();
    return {
        detener: () => {
            activo = false;
            clearTimeout(reloj);
        },
        mirarYa: leer,
    };
}
