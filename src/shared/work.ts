// Large work with its task document, `odd/tasks/<name>.md`: the `workflow` extension writes it,
// `tasks` shows its tasks and `permissions` classifies the tools. The names carry "qode_" so
// that no other extension's tool is taken for one of these.

import type { Task } from "./tasks.ts";

export const SIZE_TOOL = "qode_size_task";
export const START_WORK_TOOL = "qode_start_work";
export const UPDATE_WORK_TOOL = "qode_update_work";
export const INTEGRATE_WORK_TOOL = "qode_integrate_work";
export const REPORT_CHECK_TOOL = "qode_report_check";

// The type of the message with which a work is resumed.
export const WORK_MESSAGE = "qode-work";

// The document's tasks changed or were recovered. Sent through `pi.events`.
export const WORK_EVENT = "qode:work-tasks";
export interface WorkNotice {
    tasks: readonly Task[];
}

// What the results of those tools and that message keep, to recover the work of a session.
export interface WorkDetails {
    name: string;
    tasks: Task[];
}
