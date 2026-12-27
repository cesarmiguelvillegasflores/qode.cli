import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Level = ReturnType<ExtensionAPI["getThinkingLevel"]>;

// From less to more. Each model supports only some.
const LEVELS: readonly Level[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export type Direction = 1 | -1;

/**
 * Moves to the next (1) or previous (-1) level the model supports and says whether it changed:
 * at the ends it does not wrap around. Pi does not tell extensions which levels are supported,
 * but it changes an invalid one to the nearest upwards or, if there is none, downwards: it
 * tries until the level changes. While it is the same, pi does not emit or save it.
 */
export function moveLevel(
    pi: Pick<ExtensionAPI, "getThinkingLevel" | "setThinkingLevel">,
    direction: Direction,
): boolean {
    const current = pi.getThinkingLevel();
    for (let i = LEVELS.indexOf(current) + direction; i >= 0 && i < LEVELS.length; i += direction) {
        pi.setThinkingLevel(LEVELS[i]!);
        if (pi.getThinkingLevel() !== current) {
            return true;
        }
    }
    return false;
}
