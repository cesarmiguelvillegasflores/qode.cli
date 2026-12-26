import { defineTool, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { fromOldSession } from "../../shared/legacy.ts";
import { PLAN_TOOL, currentMode } from "../../shared/mode.ts";
import type { Mode } from "../../shared/mode.ts";
import { TASKS_TOOL } from "../../shared/tasks.ts";
import { escapeText } from "../../shared/text.ts";
import { texts } from "./texts.ts";

// The mode it was approved with, or undefined if the user wants to go on planning.
interface Details {
    approved?: Exclude<Mode, "plan">;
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
        "need no permission, commands still ask. Carry out the plan now.",
};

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
            "investigate until they do. If they approve, carry it out right away; otherwise wait for " +
            "what they want to change.",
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
            const reply = await ctx.ui.select(t.question, [t.manual, t.auto, t.follow], {
                blockedKind: "permission",
                ...(signal && { signal }),
            });
            const approved =
                reply === t.manual ? "manual" : reply === t.auto ? "auto" : undefined;
            if (!approved) {
                // Includes Esc. The agent stops and the user writes what to change.
                return {
                    content: [
                        {
                            type: "text",
                            text: "The user did not approve the plan yet. Plan mode is still on: wait for what they want to change.",
                        },
                    ],
                    details: {},
                    terminate: true,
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
            const approved = fromOldSession(result.details)?.approved;
            return new Text(
                approved ? theme.fg("success", t.approved(approved)) : theme.fg("muted", t.pending),
                0,
                0,
            );
        },
    });
}

function createParameters() {
    return Type.Object({
        plan: Type.String({
            description:
                "The plan, in Markdown and in the user's language: what will change and why, the files " +
                "involved, the steps in order and how to check the result. Concise, with no code dumps " +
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
