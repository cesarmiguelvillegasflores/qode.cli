import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import type { Guard } from "../../shared/subagents.ts";
import { createChild } from "./child.ts";
import { loadDefinitions } from "./definitions.ts";
import type { Definition } from "./definitions.ts";
import { subagentTool } from "./tool.ts";

// Subagents: the model sends them tasks, each in a session of its own, and gets their reports.
// `guard` applies to them the permissions of this session.
export function subagents(guard: Guard) {
    return (pi: ExtensionAPI) => {
        const definitions = loadDefinitions();
        const numbers = new Map<string, number>();

        // Only pi's own tools: one that another extension replaced (to run on another machine,
        // or locked in) would not be replaced in the subagent.
        function toolsFor(definition: Definition) {
            const active = new Set(pi.getActiveTools());
            const own = new Set(
                pi.getAllTools().filter((tool) => tool.sourceInfo.source === "builtin").map((tool) => tool.name),
            );
            return definition.tools.filter((tool) => active.has(tool) && own.has(tool));
        }

        pi.registerTool(
            subagentTool({
                definitions,
                toolsFor,
                create: (definition, tools, ui, ctx) =>
                    createChild({
                        ctx,
                        definition,
                        tools,
                        thinkingLevel: pi.getThinkingLevel(),
                        guard,
                        ui,
                        announce: (status, tool) =>
                            pi.events.emit(PERMISSION_EVENT, { status, tool } satisfies PermissionNotice),
                    }),
                nextNumber: (agent) => {
                    const number = (numbers.get(agent) ?? 0) + 1;
                    numbers.set(agent, number);
                    return number;
                },
                onUsage: (run, { provider, model, usage }) =>
                    pi.appendUsage({ kind: "subagent", provider, model, usage, note: `${run.agent} ${run.number}` }),
                now: Date.now,
            }),
        );

        // Their questions need the user, and without reading there is nothing they could do.
        pi.on("session_start", (_e, ctx) => {
            const others = pi.getActiveTools().filter((name) => name !== SUBAGENT_TOOL);
            const isNeeded = ctx.hasUI && definitions.some((definition) => toolsFor(definition).includes("read"));
            const wanted = isNeeded ? [...others, SUBAGENT_TOOL] : others;
            if (wanted.length !== pi.getActiveTools().length) {
                pi.setActiveTools(wanted);
            }
        });
    };
}
