import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { MODE_EVENT, currentMode } from "../../shared/mode.ts";
import { PLAN_EVENT, TASKS_EVENT, TASKS_TOOL, currentIndex } from "../../shared/tasks.ts";
import type { PlanNotice, TasksNotice, Task } from "../../shared/tasks.ts";
import { UPDATE_WORK_TOOL, WORK_EVENT } from "../../shared/work.ts";
import type { WorkNotice } from "../../shared/work.ts";
import { tasksTool } from "./tool.ts";
import { createTasks, restore } from "./list.ts";

// The todos: the model writes them in work of several steps, or they come from the approved
// plan, and it checks them off. The `sidebar` extension draws them.
export function tasks(pi: ExtensionAPI) {
    let currentOnes: readonly Task[] = [];
    // The list is that of a task document, which is updated with its own tool.
    let fromDocument = false;

    function put(newOnes: readonly Task[], document = false) {
        currentOnes = newOnes;
        fromDocument = document;
        pi.events.emit(TASKS_EVENT, { tasks: newOnes } satisfies TasksNotice);
    }

    function activate() {
        const activeOnes = pi.getActiveTools();
        const areNeeded = currentMode() !== "plan";
        if (activeOnes.includes(TASKS_TOOL) !== areNeeded) {
            pi.setActiveTools(
                areNeeded
                    ? [...activeOnes, TASKS_TOOL]
                    : activeOnes.filter((name) => name !== TASKS_TOOL),
            );
        }
    }

    pi.events.on(MODE_EVENT, activate);

    pi.registerTool(
        tasksTool(
            () => {
                // Once the work is finished, other tasks can have their own list.
                if (fromDocument && currentIndex(currentOnes) >= 0) {
                    throw new Error(`These are the tasks of a task document: update it with ${UPDATE_WORK_TOOL}.`);
                }
                return currentOnes;
            },
            put,
        ),
    );
    pi.events.on(WORK_EVENT, (data) => put((data as WorkNotice).tasks, true));

    pi.events.on(PLAN_EVENT, (data) => put(createTasks((data as PlanNotice).steps)));

    // On resuming, pi activates the tools the session had.
    const reread = (_e: unknown, ctx: ExtensionContext) => {
        activate();
        const { tasks: restored, fromDocument: document } = restore(ctx.sessionManager.getBranch());
        put(restored, document);
    };
    pi.on("session_start", reread);
    // /tree goes to another point of the conversation, with the list of back then.
    pi.on("session_tree", reread);
}
