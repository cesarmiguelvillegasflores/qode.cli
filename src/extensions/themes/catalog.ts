import { join } from "node:path";
import { texts } from "./texts.ts";

// Folder with one pi JSON per theme; pi loads it from `resources_discover`.
export const PALETTES_FOLDER = join(import.meta.dirname, "palettes");

// Pi's built-in theme that takes the terminal's colors.
export const SYSTEM = "system";

export interface ThemeEntry {
    name: string;
    title: string;
}

// In the order they appear in /theme, after system.
export const THEMES: readonly ThemeEntry[] = [
    { name: "qode-theme-dark", title: "Qode Theme Dark" },
    { name: "qode-theme-light", title: "Qode Theme Light" },
    { name: "catppuccin-mocha", title: "Catppuccin Mocha" },
    { name: "catppuccin-macchiato", title: "Catppuccin Macchiato" },
    { name: "catppuccin-frappe", title: "Catppuccin Frappé" },
    { name: "catppuccin-latte", title: "Catppuccin Latte" },
    { name: "tokyo-night", title: "Tokyo Night" },
    { name: "everforest", title: "Everforest" },
    { name: "rose-pine", title: "Rosé Pine" },
    { name: "dracula", title: "Dracula" },
    { name: "gruvbox", title: "Gruvbox" },
    { name: "nord", title: "Nord" },
    { name: "one-dark", title: "One Dark" },
    { name: "kanagawa", title: "Kanagawa" },
];

const TITLES = new Map(THEMES.map(({ name, title }) => [name, title]));

export function titleOf(name: string): string {
    if (name === SYSTEM) {
        return texts().system;
    }
    return TITLES.get(name) ?? name;
}

// system first, then qode's in their order and at the end the rest (pi's and the user's) by
// name. Only those pi has loaded.
export function sortThemes(availableOnes: readonly string[]): string[] {
    const thereIs = new Set(availableOnes);
    const ownItems = [SYSTEM, ...THEMES.map(({ name }) => name)];
    const rest = [...thereIs]
        .filter((name) => !ownItems.includes(name))
        .sort((a, b) => a.localeCompare(b));
    return [...ownItems.filter((name) => thereIs.has(name)), ...rest];
}
