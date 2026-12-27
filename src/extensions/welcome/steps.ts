import type { StepKey } from "./texts.ts";

// The welcome's script: what is pointed at and in which order. What null says is in texts.ts.
export interface Step {
    // The zone the step explains (see src/shared/zones.ts).
    zone: string;
    // Shown even if its zone is missing: then null talks in the center.
    always?: boolean;
    // Only if this other zone is not on screen: explains from `zone` something that is not
    // seen. If it may appear meanwhile (the usage), it goes right before the step that does
    // point at it, to go on with it.
    missing?: string;
    // Only with a model connected (true) or without it (false).
    withModel?: boolean;
    // Pointed at without a frame (the logo, which already stands out by itself).
    noFrame?: boolean;
    // null and the balloon go below this other zone, so as not to cover it (the summary, right
    // under the logo), even if they have to cover what is below.
    under?: string;
    text: StepKey;
}

// What is on the screen right now.
export interface Situation {
    hasZone: (id: string) => boolean;
    hasModel: boolean;
}

export const STEPS: Step[] = [
    {
        zone: "logo",
        always: true,
        noFrame: true,
        under: "summary",
        text: "greeting",
    },
    // The top bar, from left to right.
    { zone: "qode", text: "bar" },
    { zone: "folder", text: "folder" },
    { zone: "branch", text: "branch" },
    { zone: "model", withModel: true, text: "model" },
    // Only on models that can reason.
    { zone: "reasoning", text: "reasoning" },
    // Without a model, the bar does not show what was consumed.
    { zone: "model", withModel: false, text: "noModel" },
    { zone: "context", text: "context" },
    // On a narrow terminal the bar removes the speed, the cost and the usage; and the usage
    // depends on the provider reporting it.
    { zone: "context", missing: "cost", text: "hiddenCost" },
    { zone: "cost", text: "cost" },
    { zone: "context", missing: "speed", text: "hiddenSpeed" },
    { zone: "speed", text: "speed" },
    { zone: "context", missing: "usage", text: "hiddenUsage" },
    { zone: "usage", text: "usage" },
    // The panels on the right, if they fit.
    { zone: "status", text: "status" },
    { zone: "session", text: "session" },
    { zone: "integrations", text: "integrations" },
    { zone: "changes", text: "changes" },
    // These two panels are only there while there is something in them.
    { zone: "changes", missing: "subagents", text: "hiddenSubagents" },
    { zone: "subagents", text: "subagents" },
    { zone: "changes", missing: "tasks", text: "hiddenTasks" },
    { zone: "tasks", text: "tasks" },
    // The start card.
    { zone: "data", text: "data" },
    { zone: "shortcut:commands", text: "commands" },
    { zone: "shortcut:stop", text: "stop" },
    { zone: "shortcut:help", text: "help" },
    { zone: "shortcut:exit", text: "exit" },
    // Below.
    { zone: "editor", text: "editor" },
    { zone: "mode", text: "mode" },
    // Without the card in view (small terminal, or with a conversation), the shortcuts are told
    // from the chat, which is where they are pressed.
    { zone: "editor", missing: "shortcut:commands", text: "hiddenShortcuts" },
    {
        zone: "logo",
        always: true,
        noFrame: true,
        under: "summary",
        text: "farewell",
    },
];

export type Condition = Pick<Step, "zone" | "always" | "missing" | "withModel">;

export function isShown(step: Condition, { hasZone, hasModel }: Situation) {
    return (
        (step.always || hasZone(step.zone)) &&
        (step.missing === undefined || !hasZone(step.missing)) &&
        (step.withModel === undefined || step.withModel === hasModel)
    );
}

// The index of the next (`direction` 1) or previous (-1) step shown in this situation, or
// undefined if none is left in that direction.
export function otherStep(
    steps: readonly Condition[],
    from: number,
    direction: 1 | -1,
    situation: Situation,
): number | undefined {
    for (let i = from + direction; i >= 0 && i < steps.length; i += direction) {
        if (isShown(steps[i]!, situation)) {
            return i;
        }
    }
    return undefined;
}
