import type { ExtensionAPI, ExtensionContext, ThemeColor } from "@earendil-works/pi-coding-agent";

// Without a session signed in, pi uses a filler model instead of leaving it empty.
export function realModel({ model }: ExtensionContext) {
    const isFiller =
        model?.provider === "unknown" &&
        model.id === "unknown" &&
        model.api === "unknown";
    return isFiller ? undefined : model;
}

export type Level = ReturnType<ExtensionAPI["getThinkingLevel"]>;

// The one the level's name is written with, the only place it is seen. The first two do not use
// their own, meant for a border: as text it could hardly be read.
export const LEVEL_COLOR = {
    off: "dim",
    minimal: "muted",
    low: "thinkingLow",
    medium: "thinkingMedium",
    high: "thinkingHigh",
    xhigh: "thinkingXhigh",
    max: "thinkingMax",
} as const satisfies Record<Level, ThemeColor>;
