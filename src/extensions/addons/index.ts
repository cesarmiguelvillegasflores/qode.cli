import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { ADDONS_EVENT } from "../../shared/screens.ts";
import type { AddonsNotice, AddonsSection } from "../../shared/screens.ts";
import { ADDONS_KEY } from "../../shared/shortcuts.ts";
import { getTui, canOpenScreen, overQuestion } from "../../shared/tui.ts";
import { SECTIONS, openHub } from "./hub.ts";
import { BUNDLED_SKILLS, hasOwnCreator, serverConfigs } from "./inventory.ts";
import { createLive } from "./live.ts";
import { texts } from "./texts.ts";

// Skills, MCP servers and plugins (Alt+E, /qode:skills, /qode:mcp, /qode:plugins): what there
// is, and getting, turning off and removing. Everything it does, the user asks for in it.
export function addons(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    let isOpen = false;
    const live = createLive(pi);

    // The skill creator comes with qode.cli, unless the user has one with the same name.
    pi.on("resources_discover", async (_event, ctx) => {
        try {
            const where = { cwd: ctx.cwd, agentDir: getAgentDir(), projectTrusted: ctx.isProjectTrusted() };
            return (await hasOwnCreator(where)) ? undefined : { skillPaths: [BUNDLED_SKILLS] };
        } catch {
            // Unreadable settings: pi already says so.
            return { skillPaths: [BUNDLED_SKILLS] };
        }
    });

    async function open(ctx: ExtensionContext, section: AddonsSection = "skills") {
        if (ctx.mode !== "tui") {
            ctx.ui.notify(texts().interactiveOnly, "error");
            return;
        }
        if (isOpen) {
            return;
        }
        isOpen = true;
        try {
            await openHub(pi, ctx, live, section);
        } catch (error) {
            ctx.ui.notify(texts().failed(error instanceof Error ? error.message : String(error)), "error");
        } finally {
            isOpen = false;
        }
    }

    function register() {
        const t = texts();
        const commands = { "qode:skills": "skills", "qode:mcp": "mcp", "qode:plugins": "extensions" } as const;
        for (const [name, section] of Object.entries(commands)) {
            pi.registerCommand(name, { description: t.descriptions[section], handler: (_args, ctx) => open(ctx, section) });
        }
        pi.registerCommand("qode:addons", {
            description: t.description,
            handler: (args, ctx) => {
                const written = args.trim() as AddonsSection;
                return open(ctx, SECTIONS.includes(written) ? written : undefined);
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    pi.events.on(ADDONS_EVENT, (data) => {
        if (context) {
            void open(context, (data as AddonsNotice).section);
        }
    });

    pi.on("session_start", (_event, ctx) => {
        context = ctx;
        const configs = serverConfigs(ctx.cwd, getAgentDir(), ctx.isProjectTrusted());
        live.start(configs, pi.getCommands().some(({ name }) => name === "mcp"));
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((data) => {
            if (isKeyRelease(data) || !matchesKey(data, ADDONS_KEY) || !canOpenScreen(getTui(ctx))) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void overQuestion(getTui(ctx), () => open(ctx));
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });
}
