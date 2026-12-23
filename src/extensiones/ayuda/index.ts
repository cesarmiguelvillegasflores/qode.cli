import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Box, Text, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { ATAJO_AYUDA } from "../../comun/atajos.ts";
import { EVENTO_IDIOMA, idiomaActual } from "../../comun/idioma.ts";
import { ANCHO_MENU } from "../../comun/menu.ts";
import { escapar, escaparLinea } from "../../comun/texto.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { Charla } from "./charla.ts";
import type { Eleccion } from "./charla.ts";
import { crearLeccion, crearPregunta } from "./leccion.ts";
import { esTeclaAyuda } from "./tecla.ts";
import { TEMAS, buscarTema, opciones } from "./temas.ts";
import { textos } from "./textos.ts";

// El tipo de los mensajes que la ayuda envía al modelo.
export const TIPO_MENSAJE = "qode-ayuda";

// Lo que se guarda con el mensaje para dibujarlo sin el prompt.
export interface Detalles {
    tipo: "tema" | "pregunta";
    // El título del tema o la pregunta, en el idioma de cuando se envió.
    texto: string;
}

// Sin sesión iniciada Pi pone un modelo de relleno con proveedor «unknown».
export function hayModelo(ctx: Pick<ExtensionContext, "model">) {
    return ctx.model !== undefined && ctx.model.provider !== "unknown";
}

// Ayuda con null: Ctrl+H o /help abren una charla en la que se elige un tema o
// se escribe una pregunta, y el modelo del usuario da la lección.
export function ayuda(pi: ExtensionAPI) {
    function enviar(eleccion: Eleccion, ctx: ExtensionContext) {
        const t = textos();
        const idioma = idiomaActual();
        let contenido: string;
        let detalles: Detalles;
        if (eleccion.tipo === "tema") {
            const tema = buscarTema(eleccion.id)!;
            const titulo = t.temas[tema.id].titulo;
            contenido = crearLeccion(tema, titulo, idioma);
            detalles = { tipo: "tema", texto: titulo };
        } else {
            contenido = crearPregunta(eleccion.texto, idioma);
            detalles = { tipo: "pregunta", texto: eleccion.texto };
        }
        pi.sendMessage<Detalles>(
            { customType: TIPO_MENSAJE, content: contenido, display: true, details: detalles },
            // Con el agente trabajando, llega cuando termine.
            { triggerTurn: true, deliverAs: ctx.isIdle() ? "steer" : "followUp" },
        );
    }

    let abierta = false;

    async function abrir(ctx: ExtensionContext, editor: EditorComponent | undefined) {
        if (abierta) {
            return;
        }
        abierta = true;
        try {
            const eleccion = await ctx.ui.custom<Eleccion | undefined>(
                (tui, theme, _teclas, terminar) =>
                    new Charla({
                        opciones: opciones(),
                        theme,
                        filasTerminal: () => tui.terminal.rows,
                        borde: (texto) => editor?.borderColor?.(texto) ?? theme.fg("border", texto),
                        hayModelo: () => hayModelo(ctx),
                        entorno: process.env,
                        alElegir: terminar,
                        cerrar: () => terminar(undefined),
                    }),
                {
                    overlay: true,
                    overlayOptions: { anchor: "center", width: ANCHO_MENU },
                    blocked: { kind: "question", message: textos().saludo },
                },
            );
            if (eleccion) {
                enviar(eleccion, ctx);
            }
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
                const escrito = argumentos.trim().toLowerCase();
                if (escrito !== "") {
                    const tema = buscarTema(escrito);
                    if (!tema) {
                        ctx.ui.notify(
                            textos().desconocido(escaparLinea(escrito), TEMAS.map(({ id }) => id).join(", ")),
                            "error",
                        );
                    } else if (!hayModelo(ctx)) {
                        ctx.ui.notify(textos().sinModelo, "warning");
                    } else {
                        enviar({ tipo: "tema", id: tema.id }, ctx);
                    }
                } else if (ctx.mode !== "tui") {
                    ctx.ui.notify(textos().soloInteractivo, "error");
                } else {
                    const editor = componenteConFoco(obtenerTui(ctx));
                    await abrir(ctx, esEditor(editor) ? editor : undefined);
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
        const etiqueta = detalles?.tipo === "pregunta" ? t.pregunta : t.leccion;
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

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((datos) => {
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
                void abrir(ctx, editor);
            }
            return { consume: true };
        });
    });
}
