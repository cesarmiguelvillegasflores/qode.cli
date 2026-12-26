import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { fromOldSession } from "../../shared/legacy.ts";
import { PLAN_TOOL } from "../../shared/mode.ts";
import { TASK_STATUSES, TASKS_TOOL } from "../../shared/tasks.ts";
import type { TaskStatus, Task } from "../../shared/tasks.ts";

export interface Change {
    // From 1, as the model sees them.
    step: number;
    status: TaskStatus;
    note?: string;
}

export function createTasks(steps: readonly string[]): Task[] {
    return steps
        .map((step) => step.trim())
        .filter((title) => title !== "")
        .map((title) => ({ title, status: "pending" }));
}

// Fails without changing anything if a step does not exist: the model reads why. Without a new
// note the one it had is kept.
export function apply(
    tasks: readonly Task[],
    changes: readonly Change[],
    newOnes: readonly string[],
): Task[] {
    const list = [...tasks.map((task) => ({ ...task })), ...createTasks(newOnes)];
    for (const { step, status, note } of changes) {
        const task = list[step - 1];
        if (!task) {
            throw new Error(`There is no step ${step}. The steps are:\n${describe(tasks)}`);
        }
        task.status = status;
        const trimmed = note?.trim();
        if (trimmed) {
            task.note = trimmed;
        }
    }
    return list;
}

// As the model reads it.
export function describe(tasks: readonly Task[]) {
    return tasks
        .map(({ title, status, note }, i) => `${i + 1}. [${status}] ${title}${note ? ` (${note})` : ""}`)
        .join("\n");
}

// The list as it was left on this branch of the session: it comes from the saved results, so it
// also holds after /resume, /fork and /tree.
export function restore(branch: readonly SessionEntry[]): Task[] {
    for (const entry of branch.toReversed()) {
        if (entry.type !== "message" || entry.message.role !== "toolResult") {
            continue;
        }
        const { toolName, details } = entry.message;
        const data = fromOldSession(typeof details === "object" && details !== null ? details : {}) as Record<string, unknown>;
        if (toolName === TASKS_TOOL && Array.isArray(data["tasks"])) {
            return data["tasks"].filter(isTask);
        }
        if (toolName === PLAN_TOOL && data["approved"] !== undefined) {
            const steps = Array.isArray(data["steps"]) ? data["steps"] : [];
            return createTasks(steps.filter((step) => typeof step === "string"));
        }
    }
    return [];
}

// The session file may be from another version of qode or be edited.
function isTask(value: unknown): value is Task {
    if (typeof value !== "object" || value === null) {
        return false;
    }
    const { title, status, note } = value as Record<string, unknown>;
    return (
        typeof title === "string" &&
        TASK_STATUSES.some((known) => known === status) &&
        (note === undefined || typeof note === "string")
    );
}
