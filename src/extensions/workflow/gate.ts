import { isReadOnly } from "../../shared/readOnly.ts";
import { runsCommands } from "../../shared/shell.ts";
import { SUBAGENT_TOOL, WRITER_AGENT } from "../../shared/subagents.ts";

// What makes the method more than instructions: nothing is changed until the request is sized,
// and a large one needs its task document first. It is not a safety boundary (the permissions
// are): it only makes the model follow the steps.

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

// Why a change cannot be made yet, told to the model.
export function refusal({ size, documented }: Request, hasUnfinishedWork: boolean): string | undefined {
    if (documented || size === "small") {
        return undefined;
    }
    if (size === undefined) {
        return (
            "qode's workflow: size this request first with qode_size_task, then make this call again. " +
            "To continue a task document, update it with qode_update_work."
        );
    }
    return hasUnfinishedWork
        ? undefined
        : "qode's workflow: this is a large task, so it needs its document before anything changes. " +
              "Read the qode-large-task skill and open it with qode_start_work.";
}
