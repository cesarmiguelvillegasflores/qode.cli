import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { MORE_THINKING_KEY, LESS_THINKING_KEY } from "../../shared/shortcuts.ts";
import { realModel } from "../../shared/model.ts";
import { escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { moveLevel } from "./levels.ts";
import type { Direction } from "./levels.ts";
import { texts } from "./texts.ts";

// Shift+↑ and Shift+↓ raise and lower how much the model thinks. The level is seen in the top
// bar, which changes it at once.
export function reasoning(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // Not with `registerShortcut()`: `releaseKeys()` puts these keys on pi's action that
        // cycles through the levels, and pi would reject the shortcut.
        ctx.ui.onTerminalInput((data) => {
            const direction = directionOf(data);
            // In the menus the keys are theirs.
            if (!direction || isKeyRelease(data) || !isEditor(focusedComponent(tui))) {
                return undefined;
            }
            const model = realModel(ctx);
            if (model?.reasoning) {
                moveLevel(pi, direction);
            } else {
                const t = texts();
                ctx.ui.notify(model ? t.noLevels(escapeLine(model.id)) : t.noModel, "info");
            }
            return { consume: true };
        });
    });
}

function directionOf(data: string): Direction | undefined {
    if (matchesKey(data, MORE_THINKING_KEY)) {
        return 1;
    }
    return matchesKey(data, LESS_THINKING_KEY) ? -1 : undefined;
}
