import type { Activity } from "../../shared/activity.ts";
import { PLAN_TOOL } from "../../shared/mode.ts";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { BACKGROUND_TOOL } from "../../shared/shell.ts";
import { TASKS_TOOL } from "../../shared/tasks.ts";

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

// A read takes milliseconds: without a minimum, its state would never be seen.
export const MINIMUM = 900;

// What the agent is doing at each moment. `announce` receives every change.
export class Tracking {
    private readonly announce: (activity: Activity | undefined) => void;
    private visible: Activity | undefined;
    private readonly inProgress = new Map<string, Activity>();
    // The tool whose call the model is writing: with a long file, nearly all the time goes into
    // that and not into running it.
    private writing: Activity | undefined;
    // A tool that started while something else was being shown.
    private notShown: Activity | undefined;
    private waiting: ReturnType<typeof setTimeout> | undefined;

    constructor(announce: (activity: Activity | undefined) => void) {
        this.announce = announce;
    }

    start() {
        this.terminate();
        this.show("thinking");
    }

    terminate() {
        clearTimeout(this.waiting);
        this.waiting = undefined;
        this.inProgress.clear();
        this.writing = undefined;
        this.notShown = undefined;
        if (this.visible) {
            this.visible = undefined;
            this.announce(undefined);
        }
    }

    // The model is thinking or replying.
    answers() {
        this.writing = undefined;
        this.update();
    }

    writes(tool: string) {
        this.writing = activityOf(tool);
        this.annotate(this.writing);
    }

    uses(id: string, tool: string) {
        const activity = activityOf(tool);
        this.inProgress.set(id, activity);
        this.annotate(activity);
    }

    ends(id: string) {
        this.inProgress.delete(id);
        this.writing = undefined;
        this.update();
    }

    private annotate(activity: Activity) {
        if (activity !== this.visible) {
            this.notShown = activity;
        }
        this.update();
    }

    private current(): Activity {
        return [...this.inProgress.values()].at(-1) ?? this.writing ?? "thinking";
    }

    private update() {
        // Without `visible` the agent is not working: the event came late.
        if (!this.visible || this.waiting) {
            return;
        }
        const next = this.notShown ?? this.current();
        this.notShown = undefined;
        if (next !== this.visible) {
            this.show(next);
        }
    }

    private show(activity: Activity) {
        this.visible = activity;
        this.announce(activity);
        this.waiting = setTimeout(() => {
            this.waiting = undefined;
            this.update();
        }, MINIMUM);
    }
}
