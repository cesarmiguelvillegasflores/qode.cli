import { defineTool } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { escapeLine } from "../../shared/text.ts";
import { SIZE_TOOL } from "../../shared/work.ts";
import type { Size } from "./gate.ts";
import { texts } from "./texts.ts";

// What makes a task large. The model answers each one and the size follows from the answers, so
// there is nothing in between to fall into.
const REASONS = {
    new_feature: {
        text: "newFeature",
        question:
            "Does it add a feature or capability the user would name by itself (user management, sign-in, a cart, " +
            "a search, an export), even if you could write it in one go?",
    },
    across_project: { text: "acrossProject", question: "Does it migrate, redesign or rewrite across the project?" },
    several_parts: {
        text: "severalParts",
        question: "Does it have several parts that each work and could be checked or committed on their own?",
    },
    can_be_lost: {
        text: "canBeLost",
        question:
            "Does it have several agreed requirements that could be lost, span sessions or wait on something external?",
    },
} as const;

type Reason = keyof typeof REASONS;
const NAMES = Object.keys(REASONS) as Reason[];

export interface SizeDetails {
    size: Size;
    reasons: Reason[];
    // The model's conclusion, for the user. Conversations saved before it was asked have none.
    reason?: string;
}

const NEXT = {
    small: "Small task: do it, with no document, plan or commit unless asked, and verify it.",
    large:
        "Large task: change nothing yet. Read the qode-large-task skill, list the requirements and steps to the " +
        "user, and open it with qode_start_work. If it is part of a task document you are already working on, " +
        "add it there with qode_update_work instead.",
    plan:
        "Large task: change nothing yet. qode is in plan mode. Read the qode-large-task skill, settle the " +
        "scope with the user, and present what stays in and out, the requirements and the steps with " +
        "present_plan. Once it is approved, open the work with qode_start_work.",
    approved:
        "Large task, and its plan is already approved: do not ask for it again, open the work with " +
        "qode_start_work.",
};

// What is left to do before a large task can start: present its plan, or only open it.
export type Planning = "plan" | "approved" | undefined;

export function sizeTaskTool(sized: (size: Size) => Planning | void) {
    return defineTool<ReturnType<typeof parameters>, SizeDetails>({
        name: SIZE_TOOL,
        label: "Size the task",
        description:
            "Size the current request before changing anything: answer each question and get whether it is a small " +
            "or a large task, and what to do next. Until then, write, edit and commands that change are refused.",
        promptSnippet: "Size each request before changing anything",
        promptGuidelines: [
            `Call ${SIZE_TOOL} once for each request that will change something, after the user's answers have ` +
                "settled what it includes and before the first change. If in doubt about a question, answer true",
        ],
        parameters: parameters(),
        defaultActive: false,
        executionMode: "sequential",
        async execute(_id, params) {
            const reasons = NAMES.filter((name) => params[name] === true);
            const size: Size = reasons.length > 0 ? "large" : "small";
            const planning = sized(size);
            const next = NEXT[planning ?? size];
            return { content: [{ type: "text", text: next }], details: { size, reasons, reason: params.reason } };
        },
        renderCall: () => new Container(),
        renderResult(result, _options, theme) {
            const { details } = result;
            if (!details?.size) {
                return new Container();
            }
            const t = texts().size;
            const kinds = details.reasons.filter((name) => Object.hasOwn(REASONS, name)).map((name) => t[REASONS[name].text]);
            const why = [kinds.join(", "), details.reason?.replace(/\s+/g, " ").trim()].filter(Boolean).join(" · ");
            return new Text(
                theme.fg("toolTitle", theme.bold(t[details.size])) +
                    (why ? theme.fg("muted", ` · ${escapeLine(why)}`) : ""),
                0,
                0,
            );
        },
    });
}

function parameters() {
    const answer = (name: Reason) => Type.Boolean({ description: REASONS[name].question });
    return Type.Object({
        new_feature: answer("new_feature"),
        across_project: answer("across_project"),
        several_parts: answer("several_parts"),
        can_be_lost: answer("can_be_lost"),
        // Last, so it concludes from the answers.
        reason: Type.String({
            description:
                "Why this request is small or large, for the user to read next to the size: one short sentence in " +
                "the language they write in, about what this request changes, without repeating the questions.",
        }),
    });
}
