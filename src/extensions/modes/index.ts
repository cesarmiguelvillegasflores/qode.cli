import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { MODE_KEY, keyName } from "../../shared/shortcuts.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import {
    MODE_COLOR,
    MODE_EVENT,
    MODE_STATUS,
    PLAN_TOOL,
    MODES,
    INITIAL_MODE,
    isMode,
    currentMode,
    setMode,
} from "../../shared/mode.ts";
import type { Mode } from "../../shared/mode.ts";
import { PLAN_EVENT } from "../../shared/tasks.ts";
import type { PlanNotice } from "../../shared/tasks.ts";
import { escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { planTool } from "./plan.ts";
import { texts } from "./texts.ts";

// Los modos plan, manual y auto: Shift+Tab o /mode para cambiar, y el actual
// debajo del chat. Qué permite cada uno lo decide la extensión de permisos.
export function modes(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;

    function show() {
        if (context?.mode === "tui") {
            const { theme } = context.ui;
            const mode = currentMode();
            context.ui.setStatus(
                MODE_STATUS,
                theme.fg(MODE_COLOR[mode], mode) + theme.fg("dim", ` · ${keyName(MODE_KEY)}`),
            );
        }
    }

    function change(mode: Mode) {
        setMode(mode);
        const activeOnes = pi.getActiveTools();
        const withPlan = mode === "plan";
        // Al reanudar una sesión, Pi activa las herramientas que tenía.
        if (activeOnes.includes(PLAN_TOOL) !== withPlan) {
            pi.setActiveTools(
                withPlan
                    ? [...activeOnes, PLAN_TOOL]
                    : activeOnes.filter((name) => name !== PLAN_TOOL),
            );
        }
        pi.events.emit(MODE_EVENT, mode);
        show();
    }

    pi.registerTool(
        planTool((mode, steps) => {
            change(mode);
            pi.events.emit(PLAN_EVENT, { steps } satisfies PlanNotice);
        }),
    );

    pi.on("session_start", (_e, ctx) => {
        context = ctx;
        // Como los permisos de sesión: auto nunca queda puesto sin querer.
        change(INITIAL_MODE);
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // Como en `razonamiento`: Pi reserva esta tecla para una acción suya.
        ctx.ui.onTerminalInput((data) => {
            if (
                !matchesKey(data, MODE_KEY) ||
                isKeyRelease(data) ||
                // En los menús las teclas son suyas.
                !isEditor(focusedComponent(tui))
            ) {
                return undefined;
            }
            change(MODES[(MODES.indexOf(currentMode()) + 1) % MODES.length]!);
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });

    function register() {
        pi.registerCommand("mode", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const written = prefix.trim();
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
                const options = MODES.filter(
                    (mode) => mode.startsWith(written) && mode !== written,
                ).map((mode) => ({
                    value: mode,
                    label: mode,
                    description: texts().modes[mode].replace(`${mode}: `, ""),
                }));
                return options.length > 0 ? options : null;
            },
            handler: async (args, ctx) => {
                const { title, modes: descriptions, unknown } = texts();
                let value: string | undefined = args.trim().toLowerCase();
                if (!value) {
                    const reply = await ctx.ui.select(title, MODES.map((mode) => descriptions[mode]));
                    value = MODES.find((mode) => descriptions[mode] === reply);
                }
                if (isMode(value)) {
                    change(value);
                } else if (value) {
                    ctx.ui.notify(unknown(escapeLine(value), MODES.join(", ")), "error");
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
