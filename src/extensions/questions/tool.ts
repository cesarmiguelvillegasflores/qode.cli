import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { fromOldSession } from "../../shared/legacy.ts";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { escapeText, escapeLine } from "../../shared/text.ts";
import { texts } from "./texts.ts";

export interface Option {
    label: string;
    description?: string;
}

interface Details {
    // Sin ella, el usuario no respondió.
    reply?: string;
}

// Lo que contestó el usuario, o undefined si cerró la pregunta.
export async function askQuestion(
    ui: Pick<ExtensionContext["ui"], "select" | "input">,
    question: string,
    options: readonly Option[],
    signal?: AbortSignal,
): Promise<string | undefined> {
    const { other, writing } = texts();
    const settings = signal ? { signal } : {};
    // Numeradas: así ninguna se confunde con otra ni con la de escribir.
    const lines = options.map(({ label, description }, i) => {
        const detail = description ? ` · ${escapeLine(description)}` : "";
        return `${i + 1}. ${escapeLine(label)}${detail}`;
    });
    const chosen = await ui.select(escapeText(question), [...lines, other], {
        blockedKind: "question",
        ...settings,
    });
    if (chosen === other) {
        return (await ui.input(escapeText(question), writing, settings))?.trim() || undefined;
    }
    return options[lines.indexOf(chosen ?? "")]?.label;
}

// Lo que lee el modelo va en inglés y no se traduce.
export const questionTool = defineTool<ReturnType<typeof createParameters>, Details>({
    name: QUESTION_TOOL,
    label: "Question",
    description:
        "Ask the user one question and let them pick an option or write their own answer. Use it when a " +
        "decision is theirs and the request and the project do not settle it.",
    promptSnippet: "Ask the user a question with options to choose from",
    promptGuidelines: [
        `Use ${QUESTION_TOOL} only for what you cannot find out yourself and that changes what you ` +
            "do next. Put the option you recommend first. Do not use it to ask for permission: that is " +
            "asked automatically",
    ],
    parameters: createParameters(),
    // Solo la llama el modelo, y no a la vez que otras.
    exposure: "model-only",
    executionMode: "sequential",
    async execute(_id, { question, options }, signal, _progress, ctx) {
        const reply = await askQuestion(ctx.ui, question, options, signal);
        if (reply === undefined) {
            // El agente se detiene y el usuario escribe lo que quiera.
            return {
                content: [{ type: "text", text: "The user did not answer. Wait for what they tell you." }],
                details: {},
                terminate: true,
            };
        }
        return { content: [{ type: "text", text: `The user answered: ${reply}` }], details: { reply } };
    },
    renderCall({ question }, theme) {
        // Aún no está mientras el modelo empieza a escribirla.
        return new Text(theme.fg("toolTitle", theme.bold(escapeText(question ?? ""))), 0, 0);
    },
    renderResult(result, _options, theme) {
        const t = texts();
        const reply = fromOldSession(result.details)?.reply;
        return new Text(
            reply === undefined
                ? theme.fg("muted", t.noReply)
                : theme.fg("success", t.reply(escapeLine(reply))),
            0,
            0,
        );
    },
});

function createParameters() {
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
