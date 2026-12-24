import { keyText } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Box, Text, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { ATAJO_AYUDA, nombreDeTecla } from "../../comun/atajos.ts";
import { EVENTO_IDIOMA, idiomaActual } from "../../comun/idioma.ts";
import { reservarIzquierda } from "../../comun/lado.ts";
import { Bocadillo } from "../../comun/null/bocadillo.ts";
import { RESERVA_AL_LADO } from "../../comun/null/escena.ts";
import { zonaDePose } from "../../comun/null/movimiento.ts";
import type { Pose } from "../../comun/null/movimiento.ts";
import { escapar, escaparLinea } from "../../comun/texto.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { EVENTO_COMANDO } from "../../comun/comando.ts";
import type { AvisoComando } from "../../comun/comando.ts";
import { EVENTO_PERMISO } from "../../comun/permiso.ts";
import type { AvisoPermiso } from "../../comun/permiso.ts";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS } from "../../comun/zonas.ts";
import type { AvisoChat, AvisoNull, AvisoZonas, EstadoChat, LugarNull, Zona } from "../../comun/zonas.ts";
import { ANCHO_CHARLA, Charla } from "./charla.ts";
import type { Eleccion } from "./charla.ts";
import { Clase } from "./clase.ts";
import type { Hecho } from "./estado.ts";
import { crearLeccion } from "./lecciones.ts";
import type { Info } from "./lecciones.ts";
import { crearPregunta } from "./pregunta.ts";
import { esTeclaAyuda } from "./tecla.ts";
import { TEMAS, buscarTema, opciones } from "./temas.ts";
import { textos } from "./textos.ts";
import type { IdTema } from "./textos.ts";

// El tipo de los mensajes que la ayuda envía al modelo.
export const TIPO_MENSAJE = "qode-ayuda";

// Lo que se guarda con el mensaje para dibujarlo sin el prompt. Las sesiones
// antiguas pueden tener lecciones («tema») enviadas al modelo.
export interface Detalles {
    tipo: "tema" | "pregunta";
    // La pregunta (o el título del tema), en el idioma de cuando se envió.
    texto: string;
}

// Sin sesión iniciada Pi pone un modelo de relleno con proveedor «unknown».
export function hayModelo(ctx: Pick<ExtensionContext, "model">) {
    return ctx.model !== undefined && ctx.model.provider !== "unknown";
}

// Donde sale el globo si null no está en pantalla: bajo la barra superior.
const SIN_NULL: Zona = { id: "null", fila: 0, col: 0, ancho: 1, alto: 1 };

// Ayuda con null: con Ctrl+H o /help sale de null, esté donde esté, un globo
// con los temas (charla.ts). Al elegir uno, null va desde ahí a dar la lección
// en persona sobre la pantalla (clase.ts); una pregunta libre la responde el
// modelo del usuario.
export function ayuda(pi: ExtensionAPI) {
    const zonasPorOrigen = new Map<string, Zona[]>();
    let clase: Clase | undefined;
    let info: Info | undefined;
    let abierta = false;
    let chat: EstadoChat = "abierto";
    // Lo que espera a que null llegue junto al chat.
    let alAbrirse: (() => void)[] = [];

    pi.events.on(EVENTO_CHAT, (datos) => {
        chat = (datos as AvisoChat).estado;
        if (chat === "abierto") {
            const esperando = alAbrirse;
            alAbrirse = [];
            esperando.forEach((seguir) => seguir());
        }
    });
    pi.events.on(EVENTO_ZONAS, (datos) => {
        const { origen, zonas } = datos as AvisoZonas;
        zonasPorOrigen.set(origen, zonas);
    });

    function leerInfo(ctx: ExtensionContext): Info {
        const comandos = pi.getCommands();
        const modelo = hayModelo(ctx) ? ctx.model : undefined;
        const tecla = (accion: Parameters<typeof keyText>[0], comando: string) => {
            const texto = keyText(accion);
            return texto === "" ? comando : nombreDeTecla(texto);
        };
        return {
            ...(modelo && { modelo: modelo.id, proveedor: modelo.provider }),
            razona: modelo?.reasoning === true,
            skills: comandos.filter(({ source }) => source === "skill").map(({ name }) => name),
            plantillas: comandos.filter(({ source }) => source === "prompt").map(({ name }) => name),
            teclas: {
                modelo: tecla("app.model.select", "/model"),
                razonamiento: tecla("app.thinking.cycle", "/thinking"),
            },
        };
    }

    function necesitaModelo(ctx: ExtensionContext, tema: IdTema) {
        return crearLeccion(tema, leerInfo(ctx)).necesitaModelo;
    }

    const avisar = (lugar: LugarNull) =>
        pi.events.emit(EVENTO_NULL, { lugar } satisfies AvisoNull);

    // Una zona por su id, o la primera que empieza por él si termina en «:».
    // Las del inicio no sirven: se desplazan con la conversación.
    function buscarZona(id: string): Zona | undefined {
        const coincide = (zona: Zona) => (id.endsWith(":") ? zona.id.startsWith(id) : zona.id === id);
        for (const [origen, zonas] of zonasPorOrigen) {
            if (origen === "inicio") {
                continue;
            }
            const zona = zonas.find(coincide);
            if (zona) {
                return zona;
            }
        }
        return undefined;
    }

    // Su sitio junto al chat o, si no cabe, el título de la barra.
    const casa = () => buscarZona("null") ?? buscarZona("qode");

    // null en miniatura y, si el chat es más alto que él, también esas filas:
    // un globo que salga de ahí no tapa lo que se escribe.
    function alLadoDelChat(): Zona | undefined {
        const mini = buscarZona("null");
        if (!mini) {
            return undefined;
        }
        const fila = Math.min(mini.fila, buscarZona("editor")?.fila ?? mini.fila);
        return { ...mini, fila, alto: mini.fila + mini.alto - fila };
    }

    function empezarLeccion(ctx: ExtensionContext, tema: IdTema) {
        // Si null está fuera por la anterior, sigue desde donde está.
        const desde: Pose | undefined = clase?.volviendo ? undefined : clase?.pose;
        clase?.cerrar();
        const tui = obtenerTui(ctx);
        info = leerInfo(ctx);
        // Los menús se corren a la derecha para que null quepa a su lado.
        reservarIzquierda(RESERVA_AL_LADO);
        const nueva: Clase = new Clase({
            tui,
            tema: () => ctx.ui.theme,
            leccion: crearLeccion(tema, info),
            info,
            zona: buscarZona,
            casa,
            alLadoDelChat,
            ...(desde && { desde }),
            avisar,
            agenteParado: () => ctx.isIdle(),
            alTerminar: () => {
                if (clase === nueva) {
                    clase = undefined;
                    info = undefined;
                    reservarIzquierda(0);
                }
            },
        });
        clase = nueva;
    }

    function preguntar(texto: string, ctx: ExtensionContext) {
        pi.sendMessage<Detalles>(
            {
                customType: TIPO_MENSAJE,
                content: crearPregunta(texto, idiomaActual()),
                display: true,
                details: { tipo: "pregunta", texto },
            },
            // Con el agente trabajando, llega cuando termine.
            { triggerTurn: true, deliverAs: ctx.isIdle() ? "steer" : "followUp" },
        );
    }

    // Lo elegido en la charla, o nada si se cerró. Con una lección en marcha,
    // null está fuera: empieza la nueva desde ahí, sigue la que estaba o, si ya
    // había terminado o la pregunta es para el modelo, vuelve a su sitio.
    function atender(eleccion: Eleccion | undefined, ctx: ExtensionContext) {
        if (eleccion?.tipo === "tema") {
            empezarLeccion(ctx, eleccion.id);
        } else if (eleccion || clase?.enCierre) {
            clase?.terminar();
        } else {
            clase?.hablar();
        }
        if (eleccion?.tipo === "pregunta") {
            preguntar(eleccion.texto, ctx);
        }
    }

    // De dónde sale el globo: de null, junto al chat o flotando en una lección.
    function nulo() {
        const pose = clase?.pose;
        return pose ? zonaDePose(pose) : (alLadoDelChat() ?? casa() ?? SIN_NULL);
    }

    async function abrir(ctx: ExtensionContext) {
        if (abierta) {
            return;
        }
        abierta = true;
        try {
            // Desde la bienvenida, null aún viaja hasta el chat.
            if (chat !== "abierto") {
                await new Promise<void>((seguir) => alAbrirse.push(seguir));
            }
            if (clase?.volviendo) {
                clase.cerrar();
            } else {
                clase?.callar();
            }
            let globo: Bocadillo;
            const eleccion = await ctx.ui.custom<Eleccion | undefined>(
                (tui, theme, _teclas, terminar) =>
                    (globo = new Bocadillo({
                        tui,
                        ancho: ANCHO_CHARLA,
                        nulo,
                        borde: (texto) => theme.fg("borderAccent", texto),
                        contenido: new Charla({
                            opciones: opciones(),
                            theme,
                            hayModelo: () => hayModelo(ctx),
                            necesitaModelo: (tema) => necesitaModelo(ctx, tema),
                            entorno: process.env,
                            alElegir: terminar,
                            cerrar: () => terminar(undefined),
                        }),
                    })),
                {
                    overlay: true,
                    overlayOptions: () => globo.opciones,
                    blocked: { kind: "question", message: textos().saludo },
                },
            );
            atender(eleccion, ctx);
        } finally {
            abierta = false;
        }
    }

    function registrar() {
        pi.registerCommand("help", {
            description: textos().descripcion,
            getArgumentCompletions: (prefijo) => {
                const escrito = prefijo.trim().toLowerCase();
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
                const temas = TEMAS.filter(({ id }) => id.startsWith(escrito) && id !== escrito).map(
                    ({ id }) => ({ value: id, label: id, description: textos().temas[id].titulo }),
                );
                return temas.length > 0 ? temas : null;
            },
            handler: async (argumentos, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(textos().soloInteractivo, "error");
                    return;
                }
                const escrito = argumentos.trim().toLowerCase();
                if (escrito === "") {
                    await abrir(ctx);
                    return;
                }
                const tema = buscarTema(escrito);
                if (!tema) {
                    ctx.ui.notify(
                        textos().desconocido(escaparLinea(escrito), TEMAS.map(({ id }) => id).join(", ")),
                        "error",
                    );
                } else if (necesitaModelo(ctx, tema.id) && !hayModelo(ctx)) {
                    ctx.ui.notify(textos().sinModelo, "warning");
                } else {
                    empezarLeccion(ctx, tema.id);
                }
            },
        });
    }

    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    // En el chat, una tarjeta en vez del prompt entero; con Ctrl+O se ve lo
    // que recibió el modelo.
    pi.registerMessageRenderer<Detalles>(TIPO_MENSAJE, (mensaje, { expanded }, theme) => {
        const t = textos();
        const detalles = mensaje.details;
        const etiqueta = detalles?.tipo === "tema" ? t.leccion : t.pregunta;
        const caja = new Box(1, 1, (texto) => theme.bg("customMessageBg", texto));
        caja.addChild(
            new Text(
                theme.fg("accent", theme.bold(`null · ${etiqueta}`)) +
                    theme.fg("text", `  ${escapar(detalles?.texto ?? "")}`),
                0,
                0,
            ),
        );
        if (expanded && typeof mensaje.content === "string") {
            caja.addChild(new Text(theme.fg("dim", escapar(mensaje.content)), 0, 1));
        }
        return caja;
    });

    // Lo que hace el usuario fuera del chat también mueve la lección.
    const apuntar = (hecho: Hecho) => clase?.apuntar(hecho);
    pi.on("model_select", (evento) => {
        if (info) {
            info.modelo = evento.model.id;
            info.proveedor = evento.model.provider;
        }
        apuntar({ tipo: "modelo" });
    });
    pi.on("thinking_level_select", () => apuntar({ tipo: "razonamiento" }));
    pi.events.on(EVENTO_PERMISO, (datos) => {
        const { estado, herramienta } = datos as AvisoPermiso;
        if (info && estado === "pregunta") {
            info.herramienta = herramienta;
        }
        clase?.preguntar(estado === "pregunta");
    });
    pi.on("tool_execution_start", (evento) => {
        if (info) {
            info.herramienta = evento.toolName;
        }
    });
    pi.on("agent_end", () => apuntar({ tipo: "respuesta" }));
    pi.events.on(EVENTO_COMANDO, (datos) => clase?.comando((datos as AvisoComando).nombre));
    // /new, /resume, /fork y /reload quitan los overlays: la lección termina.
    pi.on("session_shutdown", () => clase?.cerrar());

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((datos) => {
            // Con la charla abierta, las teclas son suyas.
            if (!abierta && clase?.abierta && !isKeyRelease(datos) && matchesKey(datos, ATAJO_AYUDA)) {
                const foco = componenteConFoco(obtenerTui(ctx));
                // Un 0x08 de una terminal antigua es Retroceso salvo con el
                // teclado en null o el chat vacío: en un menú no se sabe.
                const libre = clase.controlando || (esEditor(foco) && foco.getText() === "");
                if (esTeclaAyuda(datos, libre, process.env)) {
                    if (!isKeyRepeat(datos)) {
                        if (clase.enCierre) {
                            // «Pulsa Ctrl+H para aprender otra cosa».
                            void abrir(ctx);
                        } else {
                            // Durante la lección, pasa el teclado de qode.cli
                            // a null o se lo devuelve, también con un menú abierto.
                            clase.alternarControl();
                        }
                    }
                    return { consume: true };
                }
            }
            const deLaLeccion = clase?.tecla(datos);
            if (deLaLeccion) {
                return deLaLeccion;
            }
            if (isKeyRelease(datos) || !matchesKey(datos, ATAJO_AYUDA)) {
                return undefined;
            }
            // En los selectores de Pi la tecla conserva su función.
            const editor = componenteConFoco(obtenerTui(ctx));
            // Con el editor escrito, un 0x08 de una terminal antigua es Retroceso.
            if (!esEditor(editor) || !esTeclaAyuda(datos, editor.getText() === "", process.env)) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                void abrir(ctx);
            }
            return { consume: true };
        });
    });
}
