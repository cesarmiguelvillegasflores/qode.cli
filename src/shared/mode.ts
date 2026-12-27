import type { ThemeColor } from "@earendil-works/pi-coding-agent";

// How much freedom the agent has. It is one for the whole process: the `modes` extension
// changes it and the permissions one reads it on each call.
//   plan: investigates and proposes, without changing anything.
//   manual: asks before changing something or running a command.
//   auto: edits the project without asking; commands ask.

export const MODES = ["manual", "auto", "plan"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_COLOR: Record<Mode, ThemeColor> = { plan: "mdLink", manual: "muted", auto: "warning" };

// That of each new session.
export const INITIAL_MODE: Mode = "auto";
// Without an interface the mode cannot be seen or changed: nothing changes without a permission.
export const HEADLESS_MODE: Mode = "manual";

// With it the model presents its plan; it only exists for the model in plan mode.
export const PLAN_TOOL = "present_plan";

// Emitted through `pi.events` by the workflow, for `modes` to put the session in plan mode.
export const PLAN_MODE_EVENT = "qode:enter-plan";

// The `setStatus()` key with which the mode is shown below the chat.
export const MODE_STATUS = "qode-mode";

let current: Mode = INITIAL_MODE;

// Emitted through `pi.events` on changing mode, for the tools that depend on it.
export const MODE_EVENT = "qode:mode";

export function currentMode() {
    return current;
}

export function setMode(mode: Mode) {
    current = mode;
}

export function isMode(value: unknown): value is Mode {
    return MODES.some((mode) => mode === value);
}

// The mode the next session starts with. Only for qode's own move to a worktree: every other new
// session starts in auto.
let carried: Mode | undefined;

export function carryMode(mode: Mode | undefined) {
    carried = mode;
}

export function takeCarriedMode() {
    const mode = carried;
    carried = undefined;
    return mode;
}
