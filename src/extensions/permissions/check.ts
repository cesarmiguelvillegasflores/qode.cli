import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { currentLanguage } from "../../shared/language.ts";
import { candidates, effectiveProfile, findModel, projectOf, readProfiles } from "../../shared/profiles.ts";
import { settingsPath } from "../../shared/settings.ts";
import { historyOf, readReasoned, readVerdict, reviewRequest } from "./reviewer.ts";
import type { Action, Verdict } from "./reviewer.ts";

// Asks the reviewer's model about one action.

const WAITING = 45_000;

// The session the user sees: its messages say what they want, and it pays for the reviews.
export interface Host {
    pi: Pick<ExtensionAPI, "appendUsage" | "exec">;
    ctx: ExtensionContext;
}

/** The verdict, or undefined if it could not be had. `subagent` is the context of one. */
export async function check(
    host: Host,
    action: Action,
    signal: AbortSignal | undefined,
    subagent?: ExtensionContext,
): Promise<Verdict | undefined> {
    const { pi, ctx } = host;
    try {
        const request = reviewRequest({
            project: subagent?.cwd ?? ctx.cwd,
            agentFolder: getAgentDir(),
            action,
            history: historyOf(ctx.sessionManager.getBranch()),
            subagent: subagent && historyOf(subagent.sessionManager.getBranch()),
            language: currentLanguage() === "es" ? "Spanish" : "English",
        });
        if (!request) {
            return undefined;
        }
        const project = await projectOf((command, args, options) => pi.exec(command, args, options), ctx.cwd);
        const saved = readProfiles(settingsPath());
        const choice = effectiveProfile(ctx.sessionManager.getBranch(), saved, project).profile.guard;
        const registry = ctx.modelRegistry;
        const named = (key: string | undefined) => (key ? findModel(registry, key) : undefined);
        // Without one chosen, the cheapest recent model of the provider in use.
        const chosen =
            named(choice?.model) ??
            (ctx.model && (candidates(registry.getAvailable(), ctx.model)[0] ?? ctx.model));

        for (const model of [chosen, named(choice?.fallback)]) {
            if (!model || signal?.aborted) {
                continue;
            }
            // The reply of one check; undefined if the model failed.
            const read = async (systemPrompt: string) => {
                const timeout = AbortSignal.timeout(WAITING);
                const reply = await registry
                    .streamSimple(
                        model,
                        {
                            systemPrompt,
                            messages: [{ role: "user", content: request.text, timestamp: Date.now() }],
                        },
                        {
                            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
                            ...(choice?.thinking && choice.thinking !== "off" && { reasoning: choice.thinking }),
                        },
                    )
                    .result();
                pi.appendUsage({
                    kind: "auto-mode",
                    provider: reply.provider,
                    model: reply.model,
                    usage: reply.usage,
                    note: "auto mode check",
                });
                return reply.stopReason === "error" || reply.stopReason === "aborted"
                    ? undefined
                    : reply.content.map((part) => (part.type === "text" ? part.text : "")).join("");
            };
            const first = await read(request.systemPrompt);
            if (first === undefined) {
                continue;
            }
            const verdict = readVerdict(first);
            if (!verdict || verdict.allow) {
                return verdict;
            }
            const second = await read(request.secondPrompt);
            return second === undefined ? undefined : readReasoned(second);
        }
    } catch {
        // Without a verdict the user is asked.
    }
    return undefined;
}
