import { isReadOnly } from "../../shared/readOnly.ts";
import { runsCommands } from "../../shared/shell.ts";
import { SUBAGENT_TOOL, WRITER_AGENT } from "../../shared/subagents.ts";
import type { Task } from "../../shared/tasks.ts";

// What makes the method more than instructions: nothing is changed until the request is sized,
// a large one needs its task document first, and its steps are done one at a time. It is not a
// safety boundary (the permissions are): it only makes the model follow the steps.

export type Size = "small" | "large";

// What is known of the current request.
export interface Request {
    // How the model sized it, once it has.
    size?: Size | undefined;
    // Its task document was started, updated or resumed.
    documented: boolean;
}

export const newRequest = (): Request => ({ documented: false });

export function isChange(tool: string, input: unknown) {
    if (tool === "write" || tool === "edit" || tool === "powershell") {
        return true;
    }
    if (tool === SUBAGENT_TOOL) {
        const tasks = (input as { tasks?: unknown } | undefined)?.tasks;
        return Array.isArray(tasks) && tasks.some((task) => task?.agent === WRITER_AGENT);
    }
    return runsCommands(tool) && !isReadOnly(String((input as { command?: unknown } | undefined)?.command ?? ""));
}

// What is known of the current work.
export interface WorkState {
    // It has steps left.
    unfinished: boolean;
    // One of them is in progress.
    inProgress: boolean;
}

// The commit of a step, which comes after marking it done.
const COMMIT = /(^|&&|;|\n)\s*git\s+(add|commit)\b/;

export function isCommit(tool: string, input: unknown) {
    return runsCommands(tool) && COMMIT.test(String((input as { command?: unknown } | undefined)?.command ?? ""));
}

// Why a change cannot be made yet, told to the model.
export function refusal({ size, documented }: Request, { unfinished, inProgress }: WorkState, commits = false): string | undefined {
    if (size === "small") {
        return undefined;
    }
    if (documented || (size === "large" && unfinished)) {
        return !unfinished || inProgress || commits
            ? undefined
            : "qode's workflow: mark the step you are going to do in_progress with qode_update_work first, then " +
                  "make this call again. Steps are done one at a time.";
    }
    if (size === undefined) {
        return (
            "qode's workflow: size this request first with qode_size_task, then make this call again. " +
            "To continue a task document, update it with qode_update_work."
        );
    }
    return (
        "qode's workflow: this is a large task, so it needs its document before anything changes. " +
        "Read the qode-large-task skill and open it with qode_start_work."
    );
}

// Why the steps cannot change like that: completed all at once at the end, the user would not
// see the work advance.
export function outOfTurn(before: readonly Task[], after: readonly Task[]): string | undefined {
    const done = after.flatMap(({ status }, i) => (status === "completed" && before[i]?.status !== "completed" ? [i] : []));
    if (done.length > 1) {
        return "Complete one step per call, when it is done: mark it in_progress, do it, complete it, and go on with the next.";
    }
    if (done.some((i) => before[i]?.status !== "in_progress")) {
        return `Step ${done[0]! + 1} was not in progress: mark it in_progress when you start it, and complete it in a later call.`;
    }
    const started = after.some(({ status }, i) => status === "in_progress" && before[i]?.status !== "in_progress");
    return started && after.filter(({ status }) => status === "in_progress").length > 1
        ? "Only one step can be in progress."
        : undefined;
}
