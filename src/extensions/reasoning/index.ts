import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { MORE_THINKING_KEY, LESS_THINKING_KEY } from "../../shared/shortcuts.ts";
import { realModel } from "../../shared/model.ts";
import { escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { moveLevel } from "./levels.ts";
import type { Direction } from "./levels.ts";
import { texts } from "./texts.ts";

// Shift+↑ y Shift+↓ suben y bajan cuánto piensa el modelo. El nivel se ve en la
// barra superior, que lo cambia al momento.
export function reasoning(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // No con `registerShortcut()`: `liberarTeclas()` pone estas teclas en la
        // acción de Pi que recorre los niveles, y Pi rechazaría el atajo.
        ctx.ui.onTerminalInput((data) => {
            const direction = directionOf(data);
            // En los menús las teclas son suyas.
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
