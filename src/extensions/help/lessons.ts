import type { State, Screen } from "./state.ts";
import type { TopicId } from "./texts.ts";
import { lessonTexts } from "./lesson-texts.ts";

// What is known about the user and changes what null says.
export interface Info {
    model?: string;
    provider?: string;
    // Whether the model lets you choose how much it thinks.
    reasons: boolean;
    // The commands of the skills ("skill:name") and of the templates.
    skills: string[];
    templates: string[];
    // The last tool the agent used (or asks permission for).
    tool?: string;
    // Pi's keys, which the user can change.
    keys: { model: string };
}

export interface LessonStep {
    text: (info: Info, status: State) => string;
    // What it points at: a zone (src/shared/zones.ts). If it ends in ":", the first whose id
    // starts like that, like "command:skill:".
    zone?: string;
    // When it is done, according to what is seen and what the user already did. Without a
    // condition, the step is for explaining and goes on with Enter.
    done?: (status: State) => boolean;
    // Whether it makes sense on reaching it: a step that tells what happened after something
    // the user skipped is not shown.
    onlyIf?: (status: State) => boolean;
    // The screens on which what it says makes sense (by default, the chat). On another, null
    // comments on that screen (reactions.ts).
    onScreens?: readonly Screen[];
}

export interface Lesson {
    // Needs the agent, and therefore a model.
    needsModel: boolean;
    steps: LessonStep[];
}

type Texts = ReturnType<typeof lessonTexts>;
type Value = string | ((info: Info, status: State) => string);

// A step that says `choose(texts)`, in the language of when it is drawn.
function step(choose: (t: Texts) => Value, rest: Omit<LessonStep, "text"> = {}): LessonStep {
    return {
        text: (info, status) => {
            const value = choose(lessonTexts());
            return typeof value === "function" ? value(info, status) : value;
        },
        ...rest,
    };
}

const closing = step((t) => t.closing);

// While a screen is seen, the step that explains it; on closing it, it is done.
const meanwhile = (screen: Screen) => ({
    done: (e: State) => e.screen !== screen,
    onScreens: [screen],
});

// The script of each topic. It always ends with the closing.
export function createLesson(topic: TopicId, info: Info): Lesson {
    const without = (steps: LessonStep[]): Lesson => ({ needsModel: false, steps: [...steps, closing] });
    const forModel = (steps: LessonStep[]): Lesson => ({ needsModel: true, steps: [...steps, closing] });
    switch (topic) {
        case "agent":
            return forModel([
                step((t) => t.agent.what),
                step((t) => t.agent.chat, { zone: "editor", done: (e) => e.history.sending() }),
                // If it was skipped; if something is typed later, it goes on with what the
                // agent does, which comes after.
                step((t) => t.agent.withoutTyping, { onlyIf: (e) => !e.history.sending() }),
                step((t) => t.agent.look, {
                    onlyIf: (e) => e.history.sending(),
                    done: (e) => e.history.replyAfterSend(),
                }),
            ]);
        case "model":
            return without([
                step((t) => t.model.what),
                step((t) => t.model.bar, { zone: "model" }),
                step((t) => t.model.change, {
                    zone: "model",
                    done: (e) => e.history.saw("models") || e.history.happened("model"),
                }),
                step((t) => t.model.choose, meanwhile("models")),
                step((t) => t.model.wasChanged, { zone: "model" }),
            ]);
        case "provider":
            return without([
                step((t) => t.provider.what),
                step((t) => t.provider.bar, { zone: "model" }),
                step((t) => t.provider.login, { zone: "editor", done: (e) => e.history.saw("login") }),
                step((t) => t.provider.inLogin, meanwhile("login")),
                step((t) => t.provider.secrets),
            ]);
        case "context":
            return without([
                step((t) => t.context.what),
                step((t) => t.context.bar, { zone: "context" }),
                step((t) => t.context.session, { zone: "editor", done: (e) => e.history.sending("/session") }),
                step((t) => t.context.tip),
            ]);
        case "reasoning":
            if (!info.reasons) {
                return without([
                    step((t) => t.reasoning.what),
                    step((t) => t.reasoning.noLevels, { zone: "model" }),
                ]);
            }
            return without([
                step((t) => t.reasoning.what),
                step((t) => t.reasoning.bar, { zone: "reasoning" }),
                step((t) => t.reasoning.change, {
                    zone: "reasoning",
                    done: (e) => e.history.happened("reasoning") && e.screen === "chat",
                }),
                step((t) => t.reasoning.color, { zone: "reasoning" }),
            ]);
        case "tools":
            return forModel([
                step((t) => t.tools.what),
                step((t) => t.tools.folder, { zone: "folder" }),
                step((t) => t.tools.modes, { zone: "mode" }),
                // In auto it would not ask, and in plan it could not create the file.
                step((t) => t.tools.manual, { zone: "mode", done: (e) => e.mode === "manual" }),
                step((t) => t.tools.ask, { zone: "editor", done: (e) => e.history.sending() }),
                // If the agent replies without asking permission, there is nothing to explain.
                step((t) => t.tools.waiting, {
                    onlyIf: (e) => e.history.sending(),
                    done: (e) => e.history.saw("permission") || e.history.replyAfterSend(),
                }),
                step((t) => t.tools.permission, meanwhile("permission")),
                step((t) => t.tools.end),
            ]);
        case "odd":
            return without([
                // The method from the request to the report, in its order.
                step((t) => t.odd.what),
                step((t) => t.odd.authorize),
                step((t) => t.odd.explore),
                step((t) => t.odd.ask),
                step((t) => t.odd.size),
                step((t) => t.odd.small),
                step((t) => t.odd.large),
                step((t) => t.odd.branch),
                step((t) => t.odd.document),
                step((t) => t.odd.verify),
                step((t) => t.odd.closing),
                step((t) => t.odd.resume, { zone: "editor" }),
                step((t) => t.odd.turnOff, { zone: "editor" }),
            ]);
        case "subagents":
            return without([
                step((t) => t.subagents.what),
                step((t) => t.subagents.kinds),
                step((t) => t.subagents.panel),
                step((t) => t.subagents.screen, { zone: "editor" }),
            ]);
        case "profiles":
            return without([
                step((t) => t.profiles.what),
                step((t) => t.profiles.open, { zone: "editor" }),
                step((t) => t.profiles.recommended),
            ]);
        case "review":
            return without([
                step((t) => t.review.what),
                step((t) => t.review.command, { zone: "editor" }),
                step((t) => t.review.verifier),
            ]);
        case "pull-requests":
            return without([
                step((t) => t["pull-requests"].what),
                step((t) => t["pull-requests"].size),
                step((t) => t["pull-requests"].ask, { zone: "editor" }),
            ]);
        case "sessions":
            return without([
                step((t) => t.sessions.what),
                step((t) => t.sessions.session, { zone: "editor", done: (e) => e.history.sending("/session") }),
                step((t) => t.sessions.more),
            ]);
        case "compaction":
            return without([
                step((t) => t.compaction.what),
                step((t) => t.compaction.bar, { zone: "context" }),
                step((t) => t.compaction.manual, { zone: "editor" }),
            ]);
        case "commands":
            return without([
                step((t) => t.commands.what),
                step((t) => t.commands.bar, {
                    zone: "editor",
                    done: (e) => e.chat.startsWith("/") || e.history.saw("commands"),
                }),
                step((t) => t.commands.menu, { zone: "editor", done: (e) => e.history.saw("commands") }),
                step((t) => t.commands.choose, { zone: "menu", ...meanwhile("commands") }),
                step((t) => t.commands.shortcuts),
            ]);
        case "skills":
            if (info.skills.length === 0) {
                return without([step((t) => t.skills.what), step((t) => t.skills.without)]);
            }
            return forModel([
                step((t) => t.skills.what),
                step((t) => t.skills.open, {
                    zone: "editor",
                    done: (e) => e.history.saw("commands") || e.chat.startsWith("/skill:"),
                }),
                // With the menu open it points at the chosen skill; if closed without choosing,
                // asks to open it again.
                step((t) => t.skills.here, {
                    zone: "command:skill:",
                    done: (e) => e.chat.startsWith("/skill:") || e.history.sending("/skill:"),
                    onScreens: ["commands", "chat"],
                }),
                step((t) => t.skills.write, { zone: "editor", done: (e) => e.history.sending("/skill:") }),
                step((t) => t.skills.unused, { onlyIf: (e) => !e.history.sending("/skill:") }),
                step((t) => t.skills.works, {
                    onlyIf: (e) => e.history.sending("/skill:"),
                    done: (e) => e.history.replyAfterSend("/skill:"),
                }),
            ]);
        case "mcp":
            return without([
                step((t) => t.mcp.what),
                step((t) => t.mcp.see, {
                    zone: "editor",
                    done: (e) => e.history.saw("mcp") || e.history.sending("/mcp"),
                }),
                step((t) => t.mcp.menu, meanwhile("mcp")),
                // Without servers, /mcp only warns and opens no list.
                step((t) => (_i, e) => {
                    const before = e.history.saw("mcp") ? "" : e.history.sending("/mcp") ? t.mcp.empty : t.mcp.lookAt;
                    return before === "" ? t.mcp.add : `${before} ${t.mcp.add}`;
                }),
            ]);
        case "templates":
            return without([
                step((t) => t.templates.what),
                info.templates.length > 0
                    ? step((t) => t.templates.see, { zone: "editor", done: (e) => e.chat.startsWith("/") })
                    : step((t) => t.templates.create),
            ]);
        case "extensions":
            return without([
                step((t) => t.extensions.what),
                step((t) => t.extensions.bar, { zone: "qode" }),
                step((t) => t.extensions.where),
            ]);
        case "context-files":
            return without([
                step((t) => t["context-files"].what),
                step((t) => t["context-files"].reads),
                step((t) => t["context-files"].create, { zone: "editor" }),
            ]);
    }
}
