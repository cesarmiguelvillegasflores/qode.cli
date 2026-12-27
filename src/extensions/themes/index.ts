import type {
    ExtensionAPI,
    ExtensionCommandContext,
    Theme,
} from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import {
    SYSTEM,
    THEMES,
    sortThemes,
    titleOf,
} from "./catalog.ts";
import {
    RESTORE_COLORS,
    colorChange,
    readColors,
    canChangeColors,
} from "./colors.ts";
import type { AppliedColors } from "./colors.ts";
import { createSelector } from "./selector.ts";
import { texts } from "./texts.ts";

export { argumentsWithThemes } from "./arguments.ts";

// qode's themes: pi loads them from `palettes/` with the arguments `argumentsWithThemes()`
// adds, and they appear in /settings; /theme shows them with a preview. With one of them
// active, the terminal takes its text and background (colors.ts).
export function themes(pi: ExtensionAPI) {
    const colors = readColors();
    let placedItems: AppliedColors;
    let write: ((data: string) => void) | undefined;
    // While /theme is open: its preview does not follow the terminal.
    let choosing = false;
    let review = () => {};
    let availableOnes = [SYSTEM, ...THEMES.map(({ name }) => name)];

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        availableOnes = sortThemes(ctx.ui.getAllThemes().map(({ name }) => name));

        // Pi does not announce theme changes (/settings, previews): an overlay without focus or
        // lines checks it when drawing, when the theme changes or pi invalidates the screen
        // (also on saving a setting).
        void ctx.ui.custom<void>(
            (tui) => {
                let seen: Theme | undefined;
                let pending = true;
                write = (data) => tui.terminal.write(data);
                review = () => {
                    pending = true;
                    tui.requestRender();
                };
                return {
                    render() {
                        const theme = ctx.ui.theme;
                        if (theme === seen && !pending) {
                            return [];
                        }
                        seen = theme;
                        pending = false;
                        const isActive = canChangeColors(pi.getSettings().theme, choosing)
                            ? theme.name
                            : undefined;
                        const change = colorChange(placedItems, isActive, colors);
                        if (change) {
                            placedItems = change.placedItems;
                            tui.terminal.write(change.sequence);
                        }
                        return [];
                    },
                    invalidate: () => {
                        pending = true;
                    },
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1, nonCapturing: true },
            },
        );
    });

    pi.on("session_shutdown", (event) => {
        // On /new, /resume, /fork and /reload the colors stay: the next session checks them
        // again.
        if (event.reason === "quit" && placedItems && write) {
            write(RESTORE_COLORS);
            placedItems = undefined;
        }
    });

    function register() {
        pi.registerCommand("theme", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const options = availableOnes
                    .filter((name) => name.startsWith(prefix.trim()))
                    .map((name) => ({ value: name, label: name, description: titleOf(name) }));
                return options.length > 0 ? options : null;
            },
            handler: async (args, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(texts().interactiveOnly, "error");
                    return;
                }
                choosing = true;
                try {
                    const name = args.trim() || (await choose(ctx));
                    if (!name) {
                        return;
                    }
                    const result = ctx.ui.setTheme(name);
                    if (!result.success) {
                        ctx.ui.notify(texts().notApplied(name, result.error ?? texts().unknown), "error");
                    }
                } finally {
                    // The theme is already saved or restored: the colors follow the setting.
                    choosing = false;
                    review();
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    // Opens the list with a preview. On cancelling, goes back to the previous theme.
    async function choose(ctx: ExtensionCommandContext): Promise<string | undefined> {
        const setting = pi.getSettings().theme ?? SYSTEM;
        const original = ctx.ui.theme;
        const names = sortThemes(ctx.ui.getAllThemes().map(({ name }) => name));
        const picked = await ctx.ui.custom<string | undefined>((_tui, _theme, _keys, terminate) =>
            createSelector(
                names.map((name) => ({ value: name, label: titleOf(name) })),
                original.name ?? setting,
                () => ctx.ui.theme,
                (name) => {
                    const theme = ctx.ui.getTheme(name);
                    if (theme) {
                        ctx.ui.setTheme(theme);
                    }
                },
                terminate,
            ),
        );
        if (!picked) {
            // A light/dark pair is not a theme name: the instance is restored.
            ctx.ui.setTheme(setting.includes("/") ? original : setting);
        }
        return picked;
    }
}
