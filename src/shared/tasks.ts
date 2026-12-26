// The todos: the steps of the work in progress and where the agent is. The list belongs to the
// `tasks` extension; `modes` hands it the approved plan and `sidebar` draws it. They talk
// through `pi.events`.

export const TASK_STATUSES = ["pending", "in_progress", "completed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
    title: string;
    status: TaskStatus;
    // Something the agent wanted to tell about the step.
    note?: string;
}

// With it the model writes the list and checks off the steps; in plan mode it does not have it,
// because the steps go in the plan.
export const TASKS_TOOL = "update_todos";

// The user has just approved a plan with these steps.
export const PLAN_EVENT = "qode:plan";
export interface PlanNotice {
    steps: string[];
}

// The list changed or was recovered on resuming; empty if there is none.
export const TASKS_EVENT = "qode:tasks";
export interface TasksNotice {
    tasks: readonly Task[];
}

export function completedCount(tasks: readonly Task[]) {
    return tasks.filter(({ status }) => status === "completed").length;
}

// The step it is on: the one in progress or, failing that, the first pending one. Returns -1 if
// all are done.
export function currentIndex(tasks: readonly Task[]) {
    const inProgress = tasks.findIndex(({ status }) => status === "in_progress");
    return inProgress >= 0 ? inProgress : tasks.findIndex(({ status }) => status === "pending");
}

// The list as the model reads it.
export function describe(tasks: readonly Task[]) {
    return tasks
        .map(({ title, status, note }, i) => `${i + 1}. [${status}] ${title}${note ? ` (${note})` : ""}`)
        .join("\n");
}
