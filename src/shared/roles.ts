import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { findContainer, isEditor } from "./tui.ts";

// qode.cli's own elements whose color each theme can choose: pi's tokens do not tell them
// apart, and a palette alone would paint them the same.
export interface Roles {
    // The main one: "qode.cli" and null, anywhere. "border" is the chat's, which changes in
    // bash mode.
    logo: ThemeColor | "border";
    // The start screen's summary.
    label: ThemeColor;
    datum: ThemeColor;
    value: ThemeColor;
    // What was spent in the session, in the top bar.
    cost: ThemeColor;
}

export type Role = keyof Roles;

const COMMON: Roles = {
    logo: "accent",
    label: "accent",
    datum: "muted",
    value: "muted",
    cost: "text",
};

const QODE: Roles = {
    logo: "border",
    label: "muted",
    datum: "syntaxNumber",
    value: "text",
    cost: "mdLink",
};

const OWN = new Map<string | undefined, Roles>([
    ["qode-theme-dark", QODE],
    ["qode-theme-light", { ...QODE, cost: "syntaxNumber" }],
]);

// Dimmed, the chat's border looks thinner, but the terminal mixes it with the background: on
// the light theme's cream it turns whitish, and the logo with it.
const UNDIMMED = new Set<string | undefined>(["qode-theme-light"]);

export function dimsBorder(topic: string | undefined): boolean {
    return !UNDIMMED.has(topic);
}

export function rolesOf(topic: string | undefined): Roles {
    return OWN.get(topic) ?? COMMON;
}

// The color of each kind of subagent and of its null. Every palette has these different from the
// main null's and from the text (tests/subagents/panel.test.ts).
export function agentColor(agent: string): ThemeColor {
    return agent === "explorer" ? "thinkingHigh" : "warning";
}

/**
 * Paints with a role, according to the theme, or directly with a pi token. The chat's border is
 * read each time: whoever keeps what was painted must check it.
 */
export function paintWith(tui: TUI, topic: Theme, color: Role | ThemeColor, text: string): string {
    const roles = rolesOf(topic.name);
    const token = color in roles ? roles[color as Role] : (color as ThemeColor);
    if (token !== "border") {
        return topic.fg(token, text);
    }
    // With a menu open, the editor is still in the container (panels).
    const editor = findContainer(tui)?.children.find(isEditor);
    return editor?.borderColor?.(text) ?? topic.fg("border", text);
}
