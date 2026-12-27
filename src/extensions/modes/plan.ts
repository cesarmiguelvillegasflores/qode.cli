import { defineTool, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { fromOldSession } from "../../shared/legacy.ts";
import { PLAN_TOOL, currentMode } from "../../shared/mode.ts";
import { showQuestion } from "../../shared/questionView.ts";
import type { Mode } from "../../shared/mode.ts";
import { TASKS_TOOL } from "../../shared/tasks.ts";
import { escapeText } from "../../shared/text.ts";
import { texts } from "./texts.ts";

// The mode it was approved with, or what the user asked to change in it. With neither, they
// only closed the question.
interface Details {
    approved?: Exclude<Mode, "plan">;
    changes?: string;
    // The steps of the approved plan, with which the todos are recovered on resuming the
    // session.
    steps?: string[];
}

const ALL =
    ` The steps are now the todo list the user sees: keep it up to date with ${TASKS_TOOL} as you go.`;

// What the model reads is in English and is not translated.
const APPROVED: Record<Exclude<Mode, "plan">, string> = {
    manual:
        "The user approved the plan. Plan mode is off and manual mode is on: the user is asked before " +
        "each change and command. Carry out the plan now.",
    auto:
        "The user approved the plan. Plan mode is off and auto mode is on: edits inside the project " +
        "need no permission, and commands that change something are reviewed without asking the user. " +
        "Carry out the plan now.",
};

// The modes to carry out the plan in, or else what to improve in it, written in the last row.
// Undefined if the user closed the question.
async function approval(ctx: ExtensionContext, signal: AbortSignal | undefined) {
    const t = texts().plan;
    if (ctx.mode === "tui") {
        const options = [{ label: t.auto }, { label: t.manual }];
        const asked = { question: t.question, options, recommended: false, own: t.improve };
        return showQuestion(ctx.ui, asked, signal, "permission");
    }
    // Without qode's view (RPC), writing is a second box.
    const settings = signal ? { signal } : {};
    const chosen = await ctx.ui.select(t.question, [t.auto, t.manual, t.improve], {
        blockedKind: "permission",
        ...settings,
    });
    return chosen === t.improve ? (await ctx.ui.input(t.question, t.improve, settings))?.trim() : chosen;
}

/**
 * The tool with which the model delivers its plan and the user approves it. It is only active
 * in plan mode, and with it the mode's rules enter and leave the prompt, also in the middle of
 * a turn.
 */
export function planTool(
    onApprove: (mode: Exclude<Mode, "plan">, steps: string[]) => void,
    onAsk: () => void = () => {},
) {
    return defineTool<ReturnType<typeof createParameters>, Details>({
        name: PLAN_TOOL,
        label: "Plan",
        description:
            "Show the user your complete plan and ask them to approve it. Plan mode is on: you may only " +
            "investigate until they do. If they approve, carry it out right away. If they ask for " +
            "changes, revise the plan and present it again; otherwise wait for what they tell you.",
        promptSnippet: "Show the user a plan and ask for approval, to leave plan mode",
        promptGuidelines: [
            "Plan mode is on: investigate and propose, but change nothing. edit, write and any command " +
                "that is not read-only are blocked until the user approves a plan",
            "In plan mode, explore with read, grep, find, ls and simple read-only commands such as git " +
                "status, git diff or git log. If something important is ambiguous, ask the user with ask_user before planning",
            `When the request needs changes, finish by calling ${PLAN_TOOL} with the whole plan, ` +
                "instead of writing it as a message or asking for approval yourself. If it needs no " +
                "changes, such as a question, just answer",
        ],
        parameters: createParameters(),
        defaultActive: false,
        // Not at the same time as others: it changes the mode.
        executionMode: "sequential",
        async execute(_id, { steps }, signal, _progress, ctx) {
            if (currentMode() !== "plan") {
                return {
                    content: [{ type: "text", text: "Plan mode is already off: go on with the request." }],
                    details: {},
                };
            }
            const t = texts().plan;
            onAsk();
            const reply = await approval(ctx, signal);
            const approved = reply === t.manual ? "manual" : reply === t.auto ? "auto" : undefined;
            if (!approved) {
                const text = reply
                    ? `The user did not approve the plan yet and asks for these changes:\n\n${reply}\n\n` +
                      `Plan mode is still on: revise the plan with them and present it again with ${PLAN_TOOL}.`
                    : "The user did not approve the plan yet. Plan mode is still on: wait for what they want to change.";
                return {
                    content: [{ type: "text", text }],
                    details: reply ? { changes: reply } : {},
                    // Without changes to make, the agent stops and the user says what they want.
                    ...(!reply && { terminate: true }),
                };
            }
            onApprove(approved, steps);
            return {
                content: [{ type: "text", text: APPROVED[approved] + ALL }],
                details: { approved, steps: steps },
            };
        },
        renderCall({ plan }, theme) {
            const box = new Container();
            box.addChild(new Text(theme.fg("toolTitle", theme.bold(texts().plan.title)), 0, 0));
            // Not there yet while the model starts writing it.
            if (plan) {
                box.addChild(new Markdown(`\n${escapeText(plan)}`, 0, 0, getMarkdownTheme()));
            }
            return box;
        },
        renderResult(result, _options, theme) {
            const t = texts().plan;
            const { approved, changes } = fromOldSession(result.details) ?? {};
            const pending = changes ? t.changes(escapeText(changes)) : t.pending;
            return new Text(approved ? theme.fg("success", t.approved(approved)) : theme.fg("muted", pending), 0, 0);
        },
    });
}

function createParameters() {
    return Type.Object({
        plan: Type.String({
            description:
                "The plan, in Markdown and in the user's language: what will change and why, what stays " +
                "out, the files involved, the steps in order and how to check the result. Concise, with no code dumps " +
                "and no title: the user already sees it under «Plan»",
        }),
        steps: Type.Array(Type.String(), {
            minItems: 1,
            description:
                "The steps of the plan in order, as a todo list for the user to follow your progress: one " +
                "short title each (3 to 8 words), in the user's language, including the final check",
        }),
    });
}
