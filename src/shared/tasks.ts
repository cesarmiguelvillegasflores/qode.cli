// Los todos: los pasos del trabajo en curso y por dónde va el agente. La lista es
// de la extensión `tareas`; `modos` le entrega el plan aprobado y `lateral`
// la dibuja. Se hablan por `pi.events`.

export const TASK_STATUSES = ["pending", "in_progress", "completed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
    title: string;
    status: TaskStatus;
    // Algo que el agente quiso contar del paso.
    note?: string;
}

// Con ella el modelo escribe la lista y marca los pasos; en el modo plan no la
// tiene, porque los pasos van en el plan.
export const TASKS_TOOL = "update_todos";

// El usuario acaba de aprobar un plan con estos pasos.
export const PLAN_EVENT = "qode:plan";
export interface PlanNotice {
    steps: string[];
}

// La lista cambió o se recuperó al reanudar; vacía si no hay.
export const TASKS_EVENT = "qode:tasks";
export interface TasksNotice {
    tasks: readonly Task[];
}

export function completedCount(tasks: readonly Task[]) {
    return tasks.filter(({ status }) => status === "completed").length;
}

// El paso por el que va: el que está en curso o, si no, el primero pendiente.
// Devuelve -1 si están todos hechos.
export function currentIndex(tasks: readonly Task[]) {
    const inProgress = tasks.findIndex(({ status }) => status === "in_progress");
    return inProgress >= 0 ? inProgress : tasks.findIndex(({ status }) => status === "pending");
}
