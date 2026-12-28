import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import { effectiveProfile, findModel, modelKey, projectOf, readProfiles, roleOf } from "../../shared/profiles.ts";
import { settingsPath } from "../../shared/settings.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { AGENTS_KEY } from "../../shared/shortcuts.ts";
import { SHOW_SUBAGENTS_EVENT, SUBAGENTS_EVENT, SUBAGENT_TOOL } from "../../shared/subagents.ts";
import type { Guard, ShowSubagentsNotice, SubagentsNotice } from "../../shared/subagents.ts";
import { escapeLine } from "../../shared/text.ts";
import { getTui, noQuestions, canOpenScreen, overQuestion } from "../../shared/tui.ts";
import { createChild, sessionsFolder } from "./child.ts";
import { loadDefinitions } from "./definitions.ts";
import { reviewCommand } from "./review.ts";
import type { Definition } from "./definitions.ts";
import { openScreen } from "./screen.ts";
import { Store } from "./store.ts";
import { texts } from "./texts.ts";
import { subagentTool } from "./tool.ts";

const COMMAND = "qode:agents";
// What the command receives to open another session: pi only switches from a command.
const OPEN = "open ";

// Subagents: the model sends them tasks, each in a session of its own, and gets their reports.
// `guard` applies to them the permissions of this session.
export function subagents(guard: Guard) {
    return (pi: ExtensionAPI) => {
        const definitions = loadDefinitions();
        const store = new Store((runs) => pi.events.emit(SUBAGENTS_EVENT, { runs } satisfies SubagentsNotice));
        let context: ExtensionContext | undefined;
        let isOpen = false;

        // Only pi's own tools: one that another extension replaced (to run on another machine,
        // or locked in) would not be replaced in the subagent.
        function toolsFor(definition: Definition) {
            const active = new Set(pi.getActiveTools());
            const own = new Set(
                pi.getAllTools().filter((tool) => tool.sourceInfo.source === "builtin").map((tool) => tool.name),
            );
            return definition.tools.filter((tool) => active.has(tool) && own.has(tool));
        }

        // What /qode:profiles gives the role of a definition.
        async function choiceFor(definition: Definition, ctx: ExtensionContext) {
            const role = roleOf(definition.name);
            if (!role) {
                return undefined;
            }
            const project = await projectOf((command, args, o) => pi.exec(command, args, o), ctx.cwd);
            const saved = readProfiles(settingsPath());
            return effectiveProfile(ctx.sessionManager.getBranch(), saved, project).profile[role];
        }

        // The models already said not to be available, so it is said once.
        const warned = new Set<string>();

        pi.registerTool(
            subagentTool({
                definitions,
                toolsFor,
                runs: store,
                backup: async (definition, ctx) => {
                    const key = (await choiceFor(definition, ctx))?.fallback;
                    return key && findModel(ctx.modelRegistry, key) ? key : undefined;
                },
                create: async (definition, tools, paths, ui, ctx, backup) => {
                    const choice = await choiceFor(definition, ctx);
                    const wanted = backup ?? choice?.model;
                    let model = wanted === undefined ? undefined : findModel(ctx.modelRegistry, wanted);
                    if (wanted !== undefined && !model) {
                        model = choice?.fallback ? findModel(ctx.modelRegistry, choice.fallback) : undefined;
                        if (!warned.has(wanted)) {
                            warned.add(wanted);
                            const instead = model ? modelKey(model) : (ctx.model?.id ?? "");
                            ctx.ui.notify(texts().missing(escapeLine(wanted), escapeLine(instead)), "warning");
                        }
                    }
                    return createChild({
                        ctx,
                        definition,
                        tools,
                        paths,
                        model: model ?? ctx.model,
                        thinkingLevel: choice?.thinking ?? pi.getThinkingLevel(),
                        guard,
                        ui,
                        announce: (status, tool) =>
                            pi.events.emit(PERMISSION_EVENT, { status, tool } satisfies PermissionNotice),
                    });
                },
                onUsage: (run, { provider, model, usage }) =>
                    pi.appendUsage({ kind: "subagent", provider, model, usage, note: `${run.agent} ${run.number}` }),
                now: Date.now,
            }),
        );

        async function open(ctx: ExtensionContext, initial?: string) {
            if (isOpen) {
                return;
            }
            if (ctx.mode !== "tui") {
                ctx.ui.notify(texts().interactiveOnly, "warning");
                return;
            }
            isOpen = true;
            try {
                await openScreen(ctx, {
                    store,
                    initial,
                    thinking: () => pi.getThinkingLevel(),
                    open: (path) =>
                        pi.sendUserMessage(`/${COMMAND} ${OPEN}${path}`, { expandPromptTemplates: true }),
                });
            } catch (error) {
                ctx.ui.notify(escapeLine(error instanceof Error ? error.message : String(error)), "error");
            } finally {
                isOpen = false;
            }
        }

        pi.on("session_start", (_e, ctx) => {
            // Their questions need the user, and without reading there is nothing they could do.
            const others = pi.getActiveTools().filter((name) => name !== SUBAGENT_TOOL);
            const isNeeded = ctx.hasUI && definitions.some((definition) => toolsFor(definition).includes("read"));
            const wanted = isNeeded ? [...others, SUBAGENT_TOOL] : others;
            if (wanted.length !== pi.getActiveTools().length) {
                pi.setActiveTools(wanted);
            }

            store.open(sessionsFolder(ctx.sessionManager.getSessionId()));
            if (ctx.mode !== "tui") {
                return;
            }
            context = ctx;
            const tui = getTui(ctx);
            // Pi removes this listener with the session.
            ctx.ui.onTerminalInput((data) => {
                // In the menus the keys are theirs.
                if (!matchesKey(data, AGENTS_KEY) || isKeyRelease(data) || !canOpenScreen(tui)) {
                    return undefined;
                }
                if (!isKeyRepeat(data)) {
                    void overQuestion(tui, () => open(ctx));
                }
                return { consume: true };
            });
        });

        pi.on("session_shutdown", () => {
            context = undefined;
        });

        pi.events.on(SHOW_SUBAGENTS_EVENT, (data) => {
            // A click can also ask for it during a question.
            if (context && noQuestions(getTui(context))()) {
                void open(context, (data as ShowSubagentsNotice).id);
            }
        });

        const review = reviewCommand(pi);
        function register() {
            review();
            pi.registerCommand(COMMAND, {
                description: texts().command,
                handler: async (args, ctx) => {
                    if (args.startsWith(OPEN)) {
                        await ctx.switchSession(args.slice(OPEN.length).trim());
                    } else {
                        await open(ctx);
                    }
                },
            });
        }
        register();
        pi.events.on(LANGUAGE_EVENT, register);
    };
}
