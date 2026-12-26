import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { MODE_EVENT, currentMode } from "../../shared/mode.ts";
import { PLAN_EVENT, TASKS_EVENT, TASKS_TOOL } from "../../shared/tasks.ts";
import type { PlanNotice, TasksNotice, Task } from "../../shared/tasks.ts";
import { tasksTool } from "./tool.ts";
import { createTasks, restore } from "./list.ts";

// Los todos: los escribe el modelo en un trabajo de varios pasos, o salen del
// plan aprobado, y los va marcando. Los dibuja la extensión `lateral`.
export function tasks(pi: ExtensionAPI) {
    let currentOnes: readonly Task[] = [];

    function put(newOnes: readonly Task[]) {
        currentOnes = newOnes;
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

    pi.registerTool(tasksTool(() => currentOnes, put));

    pi.events.on(PLAN_EVENT, (data) => put(createTasks((data as PlanNotice).steps)));

    // Al reanudar, Pi activa las herramientas que tenía la sesión.
    const reread = (_e: unknown, ctx: ExtensionContext) => {
        activate();
        put(restore(ctx.sessionManager.getBranch()));
    };
    pi.on("session_start", reread);
    // /tree lleva a otro punto de la conversación, con la lista de entonces.
    pi.on("session_tree", reread);
}
