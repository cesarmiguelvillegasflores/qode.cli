import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { fromOldSession } from "../../shared/legacy.ts";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { escapeText, escapeLine } from "../../shared/text.ts";
import { texts } from "./texts.ts";
import { QuestionView, joinAnswers, shownLabel } from "./view.ts";

export interface Option {
    label: string;
    description?: string;
}

interface Details {
    // Without it, the user did not answer.
    reply?: string;
}

// The question in pi's interface: the options and, last, a row to write in.
export async function showQuestion(
    ui: Pick<ExtensionContext["ui"], "custom" | "theme" | "getToolsExpanded" | "setToolsExpanded">,
    question: string,
    options: readonly Option[],
    signal?: AbortSignal,
    multiple?: boolean,
): Promise<string | undefined> {
    if (signal?.aborted) {
        return undefined;
    }
    let abort = () => {};
    const reply = await ui.custom<string | undefined>(
        (tui, _theme, keys, done) => {
            abort = () => done(undefined);
            signal?.addEventListener("abort", abort, { once: true });
            const view = new QuestionView({
                question,
                options,
                multiple,
                theme: () => ui.theme,
                keys,
                done,
                expandTools: () => ui.setToolsExpanded(!ui.getToolsExpanded()),
            });
            // Pi does not redraw by itself after a key that the view handles.
            const handle = view.handleInput.bind(view);
            view.handleInput = (data) => {
                handle(data);
                tui.requestRender();
            };
            return view;
        },
        // The terminal can tell the user that an answer is awaited.
        { blocked: { kind: "question", message: escapeLine(question) } },
    );
    signal?.removeEventListener("abort", abort);
    return reply;
}

// The same without qode's view, for interfaces that cannot draw it (RPC): writing is a second
// box. Undefined if the user closed the question.
export async function askQuestion(
    ui: Pick<ExtensionContext["ui"], "select" | "input">,
    question: string,
    options: readonly Option[],
    signal?: AbortSignal,
    multiple?: boolean,
): Promise<string | undefined> {
    const { other, writing, send } = texts();
    const settings = signal ? { signal } : {};
    // Numbered: that way none is confused with another or with the typing one.
    const lines = options.map((option, i) => {
        const { label, tag } = shownLabel(option, i);
        const detail = option.description ? ` · ${escapeLine(option.description)}` : "";
        return `${i + 1}. ${label}${tag}${detail}`;
    });
    const select = (offered: string[]) =>
        ui.select(escapeText(question), offered, { blockedKind: "question", ...settings });
    const write = async () => (await ui.input(escapeText(question), writing, settings))?.trim();
    if (!multiple) {
        const chosen = await select([...lines, other]);
        return chosen === other ? (await write()) || undefined : options[lines.indexOf(chosen ?? "")]?.label;
    }
    // One at a time: each pick marks or unmarks, until sending.
    const marked = new Set<number>();
    let written = "";
    for (;;) {
        const boxes = lines.map((line, i) => `[${marked.has(i) ? "✓" : " "}] ${line}`);
        const chosen = await select([...boxes, other, send]);
        if (chosen === undefined) {
            return undefined;
        }
        if (chosen === other) {
            written = (await write()) || written;
        } else if (chosen === send) {
            const reply = joinAnswers(options, marked, written);
            if (reply) {
                return reply;
            }
        } else if (!marked.delete(boxes.indexOf(chosen))) {
            marked.add(boxes.indexOf(chosen));
        }
    }
}

// What the model reads is in English and is not translated.
export const questionTool = defineTool<ReturnType<typeof createParameters>, Details>({
    name: QUESTION_TOOL,
    label: "Question",
    description:
        "Ask the user one question and let them pick an option or write their own answer. Use it when a " +
        "decision is theirs and the request and the project do not settle it. The first option is shown to " +
        "them as the recommended one, and a row to write is added after the options. With `multiple` they " +
        "mark as many as they want.",
    promptSnippet: "Ask the user a question with options to choose from",
    promptGuidelines: [
        `Use ${QUESTION_TOOL} only for what you cannot find out yourself and that changes what you ` +
            "do next. Put the option you recommend first, without writing that it is: the user sees it " +
            "marked. Do not add an option to write something else. Do not use it to ask for permission: " +
            "that is asked automatically",
        `Set \`multiple\` in ${QUESTION_TOOL} when several options can be true at once, such as which ` +
            "features or which screens something has, instead of asking yes or no for each. Leave it out " +
            "when one choice rules out the others",
    ],
    parameters: createParameters(),
    // Only the model calls it, and not at the same time as others.
    exposure: "model-only",
    executionMode: "sequential",
    async execute(_id, { question, options, multiple }, signal, _progress, ctx) {
        const ask = ctx.mode === "tui" ? showQuestion : askQuestion;
        const reply = await ask(ctx.ui, question, options, signal, multiple);
        if (reply === undefined) {
            // The agent stops and the user writes whatever they want.
            return {
                content: [{ type: "text", text: "The user did not answer. Wait for what they tell you." }],
                details: {},
                terminate: true,
            };
        }
        return { content: [{ type: "text", text: `The user answered: ${reply}` }], details: { reply } };
    },
    renderCall({ question }, theme) {
        // Not there yet while the model starts writing it.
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
            { minItems: 2, maxItems: 6, description: "2 to 4; up to 6 with `multiple`" },
        ),
        multiple: Type.Optional(Type.Boolean({ description: "Whether they can choose several options" })),
    });
}
