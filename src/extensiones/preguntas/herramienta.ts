import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { HERRAMIENTA_PREGUNTA } from "../../comun/pregunta.ts";
import { escapar, escaparLinea } from "../../comun/texto.ts";
import { textos } from "./textos.ts";

export interface Opcion {
    label: string;
    description?: string;
}

interface Detalles {
    // Sin ella, el usuario no respondió.
    respuesta?: string;
}

// Lo que contestó el usuario, o undefined si cerró la pregunta.
export async function preguntar(
    ui: Pick<ExtensionContext["ui"], "select" | "input">,
    pregunta: string,
    opciones: readonly Opcion[],
    signal?: AbortSignal,
): Promise<string | undefined> {
    const { otra, escribe } = textos();
    const ajustes = signal ? { signal } : {};
    // Numeradas: así ninguna se confunde con otra ni con la de escribir.
    const lineas = opciones.map(({ label, description }, i) => {
        const detalle = description ? ` · ${escaparLinea(description)}` : "";
        return `${i + 1}. ${escaparLinea(label)}${detalle}`;
    });
    const elegida = await ui.select(escapar(pregunta), [...lineas, otra], {
        blockedKind: "question",
        ...ajustes,
    });
    if (elegida === otra) {
        return (await ui.input(escapar(pregunta), escribe, ajustes))?.trim() || undefined;
    }
    return opciones[lineas.indexOf(elegida ?? "")]?.label;
}

// Lo que lee el modelo va en inglés y no se traduce.
export const herramientaPregunta = defineTool<ReturnType<typeof crearParametros>, Detalles>({
    name: HERRAMIENTA_PREGUNTA,
    label: "Question",
    description:
        "Ask the user one question and let them pick an option or write their own answer. Use it when a " +
        "decision is theirs and the request and the project do not settle it.",
    promptSnippet: "Ask the user a question with options to choose from",
    promptGuidelines: [
        `Use ${HERRAMIENTA_PREGUNTA} only for what you cannot find out yourself and that changes what you ` +
            "do next. Put the option you recommend first. Do not use it to ask for permission: that is " +
            "asked automatically",
    ],
    parameters: crearParametros(),
    // Solo la llama el modelo, y no a la vez que otras.
    exposure: "model-only",
    executionMode: "sequential",
    async execute(_id, { question, options }, signal, _avance, ctx) {
        const respuesta = await preguntar(ctx.ui, question, options, signal);
        if (respuesta === undefined) {
            // El agente se detiene y el usuario escribe lo que quiera.
            return {
                content: [{ type: "text", text: "The user did not answer. Wait for what they tell you." }],
                details: {},
                terminate: true,
            };
        }
        return { content: [{ type: "text", text: `The user answered: ${respuesta}` }], details: { respuesta } };
    },
    renderCall({ question }, theme) {
        // Aún no está mientras el modelo empieza a escribirla.
        return new Text(theme.fg("toolTitle", theme.bold(escapar(question ?? ""))), 0, 0);
    },
    renderResult(resultado, _opciones, theme) {
        const t = textos();
        const respuesta = resultado.details?.respuesta;
        return new Text(
            respuesta === undefined
                ? theme.fg("muted", t.sinRespuesta)
                : theme.fg("success", t.respuesta(escaparLinea(respuesta))),
            0,
            0,
        );
    },
});

function crearParametros() {
    return Type.Object({
        question: Type.String({ description: "The question, in the user's language" }),
        options: Type.Array(
            Type.Object({
                label: Type.String({ description: "The option, a few words in the user's language" }),
                description: Type.Optional(Type.String({ description: "What choosing it means, one line" })),
            }),
            { minItems: 2, maxItems: 4 },
        ),
    });
}
