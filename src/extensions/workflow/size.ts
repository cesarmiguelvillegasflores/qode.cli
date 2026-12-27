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
    // The model's conclusion, for the user, and the longer one shown only expanded.
    // Conversations saved before they were asked have none.
    reason?: string;
    detail?: string;
    // A request already sized as large that the model tried to lower.
    kept?: boolean;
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
    kept:
        "This request was already sized as large, and that stays until the user's next message: follow the steps " +
        "of a large task. If you think it was wrong, tell the user and let them say so.",
};

// What is left to do before a large task can start, present its plan or only open it, or that
// the size stays what it was.
export type Planning = "plan" | "approved" | "kept" | undefined;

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
            const content = [{ type: "text" as const, text: NEXT[planning ?? size] }];
            if (planning === "kept") {
                // Its reasons would say why it is small, next to "large".
                return { content, details: { size: "large", reasons: [], kept: true } };
            }
            return { content, details: { size, reasons, reason: params.reason, detail: params.detail } };
        },
        renderCall: () => new Container(),
        renderResult(result, { expanded }, theme) {
            const { details } = result;
            if (!details?.size) {
                return new Container();
            }
            const t = texts().size;
            const oneLine = (text: unknown) => (typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "");
            const has = (name: Reason) => details.reasons.includes(name);
            const kinds = NAMES.filter(has).map((name) => t[REASONS[name].text]);
            const why = [details.kept ? t.kept : kinds.join(", "), oneLine(details.reason)].filter(Boolean).join(" · ");
            const line = new Text(
                theme.fg("toolTitle", theme.bold(t[details.size])) +
                    (why ? theme.fg("muted", ` · ${escapeLine(why)}`) : ""),
                0,
                0,
            );
            if (!expanded || details.kept) {
                return line;
            }
            // Asked for with Ctrl+O: the longer why and how each question was answered.
            const full = new Container();
            full.addChild(line);
            const detail = oneLine(details.detail);
            if (detail) {
                full.addChild(new Text(theme.fg("text", escapeLine(detail)), 2, 0));
            }
            const answers = NAMES.map((name) => `${t[REASONS[name].text]}: ${has(name) ? t.yes : t.no}`);
            full.addChild(new Text(theme.fg("muted", answers.join("\n")), 2, 0));
            return full;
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
        detail: Type.String({
            description:
                "The longer explanation behind that reason, which the user sees only if they expand it: two to four " +
                "sentences in their language about what the request touches (files or areas, parts, requirements) " +
                "and why that makes it small or large.",
        }),
    });
}
