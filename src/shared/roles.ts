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

export type Rgb = readonly [number, number, number];

// Each kind of subagent has its own color, so its null is never taken for the main one: themes
// built from the terminal's palette can give two of their tokens the same. The second is for
// themes whose main color is close to the first.
const AGENT_COLORS: Record<string, { dark: readonly [Rgb, Rgb]; light: readonly [Rgb, Rgb] }> = {
    explorer: {
        dark: [[245, 158, 66], [80, 200, 170]],
        light: [[176, 86, 0], [13, 118, 100]],
    },
};
// Nearer than this, two colors are taken for one.
export const APART = 90;

export const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function agentRgb(agent: string, topic: Theme): Rgb {
    const colors = AGENT_COLORS[agent] ?? AGENT_COLORS["explorer"]!;
    const [first, second] = colors[topic.appearance === "light" ? "light" : "dark"];
    const role = rolesOf(topic.name).logo;
    const main = /38;2;(\d+);(\d+);(\d+)/.exec(topic.getFgAnsi?.(role) ?? "");
    const isClose = main && distance(first, [Number(main[1]), Number(main[2]), Number(main[3])]) < APART;
    return isClose ? second : first;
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
