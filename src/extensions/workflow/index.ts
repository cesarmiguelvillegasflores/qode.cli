import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { settingsPath } from "../../shared/settings.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { escapeLine } from "../../shared/text.ts";
import { workflowEnabled, saveWorkflow } from "./setting.ts";
import { SKILLS_FOLDER, readRules } from "./methodology.ts";
import { texts } from "./texts.ts";

const COMMAND = "qode:workflow";

// La forma de trabajar de qode: unas reglas cortas en el prompt, el detalle en
// skills y /qode:workflow para apagarla.
export function workflow(pi: ExtensionAPI) {
    const path = settingsPath();
    const rules = readRules();

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        if (workflowEnabled(path)) {
            systemPromptOptions.sections["workflow"] = rules;
        }
    });
    // Pi lo pregunta al empezar y con /reload.
    pi.on("resources_discover", () => (workflowEnabled(path) ? { skillPaths: [SKILLS_FOLDER] } : undefined));

    function change(isActive: boolean, ctx: ExtensionCommandContext) {
        try {
            saveWorkflow(path, isActive);
            ctx.ui.notify(isActive ? texts().enabled : texts().disabled, "info");
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(texts().unsaved(escapeLine(reason)), "error");
        }
    }

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().description,
            handler: async (args, ctx) => {
                const value = args.trim().toLowerCase();
                const { title, activate, disable } = texts();
                if (value === "on" || value === "off") {
                    change(value === "on", ctx);
                } else if (value) {
                    ctx.ui.notify(texts().unknown(escapeLine(value)), "error");
                } else {
                    const reply = await ctx.ui.select(title, [activate, disable]);
                    if (reply !== undefined) {
                        change(reply === activate, ctx);
                    }
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
