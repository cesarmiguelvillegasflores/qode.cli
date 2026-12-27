import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { ASK_EVENT } from "../../shared/ask.ts";
import { MODE_KEY, keyName } from "../../shared/shortcuts.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import {
    MODE_COLOR,
    MODE_EVENT,
    PLAN_MODE_EVENT,
    MODE_STATUS,
    PLAN_TOOL,
    MODES,
    INITIAL_MODE,
    isMode,
    currentMode,
    setMode,
    takeCarriedMode,
} from "../../shared/mode.ts";
import type { Mode } from "../../shared/mode.ts";
import { PLAN_EVENT } from "../../shared/tasks.ts";
import type { PlanNotice } from "../../shared/tasks.ts";
import { escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { planTool } from "./plan.ts";
import { texts } from "./texts.ts";

// The plan, manual and auto modes: Shift+Tab or /mode to change, and the current one below the
// chat. What each allows is decided by the permissions extension.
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
        // On resuming a session, pi activates the tools it had.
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
        planTool(
            (mode, steps) => {
                change(mode);
                pi.events.emit(PLAN_EVENT, { steps } satisfies PlanNotice);
            },
            () => pi.events.emit(ASK_EVENT, undefined),
        ),
    );

    pi.events.on(PLAN_MODE_EVENT, () => change("plan"));

    pi.on("session_start", (_e, ctx) => {
        context = ctx;
        // Every session starts in auto, whatever the last one was in. Only qode's move of the
        // conversation to a worktree keeps it.
        change(takeCarriedMode() ?? INITIAL_MODE);
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        // As in `reasoning`: pi reserves this key for one of its actions.
        ctx.ui.onTerminalInput((data) => {
            if (
                !matchesKey(data, MODE_KEY) ||
                isKeyRelease(data) ||
                // In the menus the keys are theirs.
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
                // Once complete it is not suggested: Enter would accept the suggestion instead
                // of running the command.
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
