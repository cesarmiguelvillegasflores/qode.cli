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

// Each kind of subagent has its own color, so its null is never taken for the main one or for
// another kind's: themes built from the terminal's palette can give two of their tokens the same.
// The reviewers are one kind.
const KINDS = ["explorer", "writer", "verifier", "review"] as const;
type Kind = (typeof KINDS)[number];
const AGENT_COLORS: Record<"dark" | "light", Record<Kind, Rgb>> = {
    dark: { explorer: [245, 158, 66], writer: [106, 200, 110], verifier: [245, 100, 140], review: [80, 190, 245] },
    light: { explorer: [176, 86, 0], writer: [40, 125, 45], verifier: [180, 40, 105], review: [0, 105, 175] },
};
// For themes whose main color is close to one of those.
const SPARE_COLORS: Record<"dark" | "light", readonly Rgb[]> = {
    dark: [[175, 145, 245], [235, 220, 80], [50, 205, 185], [110, 120, 255], [225, 225, 225]],
    light: [[110, 75, 190], [125, 105, 0], [0, 125, 110], [0, 140, 190], [150, 30, 160], [70, 70, 70]],
};
// Nearer than this, two colors are taken for one.
export const APART = 70;

export const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function agentRgb(agent: string, topic: Theme): Rgb {
    const wanted = agent.startsWith("review-") ? "review" : (KINDS.find((kind) => kind === agent) ?? "explorer");
    const shade = topic.appearance === "light" ? "light" : "dark";
    const role = rolesOf(topic.name).logo;
    const main = /38;2;(\d+);(\d+);(\d+)/.exec(topic.getFgAnsi?.(role) ?? "");
    // Given in order, so that two kinds never end up with the same spare one.
    const taken: Rgb[] = main ? [[Number(main[1]), Number(main[2]), Number(main[3])]] : [];
    for (const kind of KINDS) {
        const own = AGENT_COLORS[shade][kind];
        const color = [own, ...SPARE_COLORS[shade]].find((c) => taken.every((t) => distance(c, t) >= APART)) ?? own;
        if (kind === wanted) {
            return color;
        }
        taken.push(color);
    }
    return AGENT_COLORS[shade][wanted];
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
