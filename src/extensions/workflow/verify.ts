import { defineTool } from "@earendil-works/pi-coding-agent";
import type { MessageRenderer, SessionEntry } from "@earendil-works/pi-coding-agent";
import { Box, Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { escapeLine } from "../../shared/text.ts";
import { REPORT_CHECK_TOOL } from "../../shared/work.ts";
import { texts } from "./texts.ts";

// After integrating, the agent checks that everything works in the folder of the target. qode
// asked for it and keeps what is needed to go on in the message itself, so it is not lost with
// the move to that folder or on resuming the session.

export const VERIFY_MESSAGE = "qode:verify";

export interface Check {
    name: string;
    title: string;
    source: string;
    target: string;
    // Where the target is open, and the task's worktree.
    folder: string;
    worktree: string;
    // The target's commit before and after integrating.
    before: string;
    merge: string;
    // The works still to integrate after this one, and the branch the user named.
    rest: string[];
    into?: string | undefined;
}

export interface Outcome {
    check: Check;
    passed: boolean;
    summary: string;
}

// The message with which the model checks, or fixes what failed. It is in English.
export function verifyMessage(check: Check, failure?: string) {
    const report = `then call ${REPORT_CHECK_TOOL} with passed and a short summary in the user's language`;
    return {
        customType: VERIFY_MESSAGE,
        content:
            failure === undefined
                ? `The branch ${check.source} was integrated into ${check.target}. The conversation is in ${check.folder}: ` +
                  "use the paths of this folder. Check that everything still works together: run the project's tests, " +
                  "type check or build; if it has none, run or read through what the task changed. Do not fix, commit " +
                  `or undo anything yet: ${report}.`
                : `The user wants it fixed here, on ${check.target}: ${failure}\nFix it, run the checks again, commit, ` +
                  `${report}.`,
        display: true,
        details: check,
    };
}

/** The last integration this conversation was asked to check. */
export function pendingCheck(entries: readonly SessionEntry[]) {
    const entry = entries.findLast((entry) => entry.type === "custom_message" && entry.customType === VERIFY_MESSAGE);
    return entry?.type === "custom_message" ? (entry.details as Check | undefined) : undefined;
}

export function reportCheckTool(checked: (outcome: Outcome) => void) {
    return defineTool({
        name: REPORT_CHECK_TOOL,
        label: "Report check",
        description: "Only after qode asks you to check an integration: says whether everything works.",
        parameters: Type.Object({
            passed: Type.Boolean({ description: "True only if every check you ran passed" }),
            summary: Type.String({ description: "What you checked and, if it failed, what fails" }),
        }),
        defaultActive: false,
        executionMode: "sequential",
        async execute(_id, { passed, summary }, _signal, _update, ctx) {
            const check = pendingCheck(ctx.sessionManager.getBranch());
            if (!check) {
                throw new Error("qode did not ask to check any integration.");
            }
            checked({ check, passed, summary });
            return {
                content: [{ type: "text" as const, text: "qode takes it from here when this turn ends: stop now." }],
                details: undefined,
                terminate: true,
            };
        },
        renderCall: () => new Container(),
        renderResult: () => new Container(),
    });
}

export const drawVerify: MessageRenderer<Check> = ({ details }, _options, theme) => {
    const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
    if (details) {
        const said = texts().finish.checking(escapeLine(details.source), escapeLine(details.target));
        box.addChild(new Text(theme.fg("accent", said), 0, 0));
    }
    return box;
};
