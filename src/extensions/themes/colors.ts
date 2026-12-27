import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTES_FOLDER, SYSTEM, THEMES } from "./catalog.ts";

// Pi themes paint neither the general background nor what is typed in the editor: they come out
// with the terminal's default colors. With a qode theme active, the terminal is asked for the
// theme's text (OSC 10) and background (OSC 11), and given back its own (OSC 110 and 111) on
// switching to another theme or exiting. They always go together: with only one, the text might
// not be visible on the background.

export const RESTORE_COLORS = "\x1b]110\x1b\\\x1b]111\x1b\\";

export interface BaseColors {
    text: string;
    background: string;
}

export function colorSequence({ text, background }: BaseColors): string {
    return `\x1b]10;${text}\x1b\\\x1b]11;${background}\x1b\\`;
}

type Value = string | number;

interface ThemeJson {
    vars?: Record<string, Value>;
    colors?: { text?: Value };
    export?: { pageBg?: Value };
}

const HEX = /^#[0-9a-f]{6}$/i;

// A theme color, direct or as the name of a variable.
function resolveIt(theme: ThemeJson, color: Value | undefined): string | undefined {
    let value = color;
    const seenItems = new Set<string>();
    while (typeof value === "string" && !HEX.test(value)) {
        if (seenItems.has(value)) {
            return undefined;
        }
        seenItems.add(value);
        value = theme.vars?.[value];
    }
    return typeof value === "string" ? value.toLowerCase() : undefined;
}

// The text is `colors.text` and the background, `export.pageBg`.
export function themeColors(theme: ThemeJson): BaseColors | undefined {
    const text = resolveIt(theme, theme.colors?.text);
    const background = resolveIt(theme, theme.export?.pageBg);
    return text && background ? { text, background } : undefined;
}

export function readColors(): Map<string, BaseColors> {
    const colors = new Map<string, BaseColors>();
    for (const { name } of THEMES) {
        const path = join(PALETTES_FOLDER, `${name}.json`);
        const base = themeColors(JSON.parse(readFileSync(path, "utf8")));
        if (base) {
            colors.set(name, base);
        }
    }
    return colors;
}

// With `system` or a light/dark pair saved, pi follows the terminal's colors: if qode changed
// them, the terminal would report the change and pi would apply the saved theme again on top of
// /settings' preview. It is only safe with a fixed theme saved, or while /theme is open,
// because its preview stops following the terminal.
export function canChangeColors(
    setting: string | undefined,
    choosing: boolean,
): boolean {
    return choosing || (setting !== undefined && setting !== SYSTEM && !setting.includes("/"));
}

// The colors qode set on the terminal, or undefined if they are the terminal's.
export type AppliedColors = BaseColors | undefined;

// The sequence that takes the terminal to the active theme's colors, or undefined if it already
// has them. A theme that is not qode's leaves the terminal's.
export function colorChange(
    placedItems: AppliedColors,
    activeTheme: string | undefined,
    colors: ReadonlyMap<string, BaseColors>,
): { sequence: string; placedItems: AppliedColors } | undefined {
    const desiredOnes = activeTheme ? colors.get(activeTheme) : undefined;
    if (desiredOnes?.text === placedItems?.text && desiredOnes?.background === placedItems?.background) {
        return undefined;
    }
    return {
        sequence: desiredOnes ? colorSequence(desiredOnes) : RESTORE_COLORS,
        placedItems: desiredOnes,
    };
}
