import { join } from "node:path";
import {
    DefaultResourceLoader,
    SessionManager,
    SettingsManager,
    createAgentSession,
    getAgentDir,
} from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext, ExtensionUIContext, ModelRuntime } from "@earendil-works/pi-coding-agent";
import { userRulesSection } from "../../shared/guides.ts";
import type { Guard } from "../../shared/subagents.ts";
import type { Child } from "./run.ts";
import type { Definition } from "./definitions.ts";

export interface ChildOptions {
    ctx: ExtensionContext;
    definition: Definition;
    tools: string[];
    // The files and folders one that writes may edit.
    paths?: readonly string[] | undefined;
    // Its role's model and level (/qode:profiles), or the main agent's.
    model: ExtensionContext["model"];
    thinkingLevel: ReturnType<ExtensionAPI["getThinkingLevel"]>;
    guard: Guard;
    // The session the user sees, where the subagent's questions are asked.
    ui: ExtensionUIContext;
    announce: (status: "question" | "answered", tool: string) => void;
}

// Where their sessions are kept: apart from the user's, so /resume does not list them.
export function sessionsFolder(session: string) {
    return join(getAgentDir(), "qode-agents", session);
}

// A session of pi in this same process, with only the subagent's tools and the same
// permissions, and none of the user's skills or prompt templates. One that can change something
// also loads the user's extensions, so that what they forbid applies to it too.
export async function createChild(options: ChildOptions): Promise<Child> {
    const { ctx, definition, tools, paths, model, thinkingLevel, guard, ui, announce } = options;
    const agentDir = getAgentDir();
    const settingsManager = SettingsManager.create(ctx.cwd, agentDir, { projectTrusted: ctx.isProjectTrusted() });
    const resourceLoader = new DefaultResourceLoader({
        cwd: ctx.cwd,
        agentDir,
        settingsManager,
        noExtensions: definition.access === "read",
        noSkills: true,
        noPromptTemplates: true,
        noThemes: true,
        extensionFactories: [guard({ access: definition.access, paths, announce })],
        appendSystemPrompt: [definition.prompt, userRulesSection()].filter((part) => part !== undefined),
    });
    await resourceLoader.reload();
    // Pi internals: the main session's runtime, which also has the providers that extensions
    // registered and the keys given when starting. Check it when updating pi.
    const { runtime } = ctx.modelRegistry as unknown as { runtime?: ModelRuntime };
    const { session } = await createAgentSession({
        cwd: ctx.cwd,
        agentDir,
        resourceLoader,
        settingsManager,
        ...(runtime && { modelRuntime: runtime }),
        ...(model && { model }),
        thinkingLevel,
        tools,
        sessionManager: SessionManager.create(ctx.cwd, sessionsFolder(ctx.sessionManager.getSessionId())),
    });
    // With an interface, so what needs permission is asked and not just blocked.
    await session.bindExtensions({ uiContext: ui, mode: "rpc" });
    return {
        subscribe: (listener) => session.subscribe(listener),
        prompt: (text) => session.prompt(text),
        abort: () => session.abort(),
        // Their extensions close what they opened.
        dispose: () =>
            void session.extensionRunner
                .emit({ type: "session_shutdown", reason: "quit" })
                .catch(() => {})
                .finally(() => session.dispose()),
        getLastAssistantText: () => session.getLastAssistantText(),
        messages: () => {
            const { streamingMessage } = session.agent.state;
            return streamingMessage ? [...session.messages, streamingMessage] : session.messages;
        },
        file: session.sessionFile,
        model: session.model?.id,
        // The level the model supports, which may not be the one asked for.
        thinking: session.thinkingLevel,
    };
}
