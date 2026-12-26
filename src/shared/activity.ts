import { PLAN_TOOL } from "./mode.ts";
import { QUESTION_TOOL } from "./question.ts";
import { BACKGROUND_TOOL } from "./shell.ts";
import { TASKS_TOOL } from "./tasks.ts";

// What the agent is doing, in the words the user sees. The `activity` extension decides it and
// `chat` acts it out with null; they talk through `pi.events`.

export const ACTIVITIES = ["thinking", "exploring", "building", "running", "connecting"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const ACTIVITY_EVENT = "qode:activity";

export interface ActivityNotice {
    // undefined when the agent finishes.
    activity: Activity | undefined;
}

// The rest (subagents, MCP servers, other extensions) is "connecting".
const BY_TOOL = new Map<string, Activity>([
    ["read", "exploring"],
    ["grep", "exploring"],
    ["find", "exploring"],
    ["ls", "exploring"],
    ["write", "building"],
    ["edit", "building"],
    ["bash", "running"],
    [BACKGROUND_TOOL, "running"],
    // Planning is thinking.
    [PLAN_TOOL, "thinking"],
    [QUESTION_TOOL, "thinking"],
    [TASKS_TOOL, "thinking"],
]);

export function activityOf(tool: string): Activity {
    return BY_TOOL.get(tool) ?? "connecting";
}
