import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";
import { ASK_EVENT } from "../../shared/ask.ts";
import { REPOSITORY_EVENT } from "../../shared/git.ts";
import { userRulesSection } from "../../shared/guides.ts";
import { readSetting, settingsPath } from "../../shared/settings.ts";
import { LANGUAGE_EVENT, currentLanguage } from "../../shared/language.ts";
import { MODE_EVENT, PLAN_MODE_EVENT, PLAN_TOOL, currentMode } from "../../shared/mode.ts";
import { SpeechBubble } from "../../shared/null/bubble.ts";
import { completedCount } from "../../shared/tasks.ts";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import { escapeLine } from "../../shared/text.ts";
import { CHAT_EVENT, ZONES_EVENT } from "../../shared/zones.ts";
import type { ChatNotice, Zone, ZonesNotice } from "../../shared/zones.ts";
import { INTEGRATE_WORK_TOOL, REPORT_CHECK_TOOL, SIZE_TOOL, START_WORK_TOOL, UPDATE_WORK_TOOL, WORK_EVENT, WORK_MESSAGE } from "../../shared/work.ts";
import type { WorkDetails, WorkNotice } from "../../shared/work.ts";
import { CHECKED, COMMAND as WORK_COMMAND, FINISH, INTEGRATE, MOVE, RELEASE, workCommand } from "./command.ts";
import type { MessageDetails } from "./command.ts";
import { VERIFY_MESSAGE, drawVerify, reportCheckTool } from "./verify.ts";
import type { Outcome } from "./verify.ts";
import { isDone, isName } from "./documents.ts";
import type { Work } from "./documents.ts";
import { FINISHED_MESSAGE, drawFinished } from "./finish.ts";
import { isChange, isCommit, newRequest, refusal } from "./gate.ts";
import type { Size } from "./gate.ts";
import { SKILLS_FOLDER, readRules } from "./methodology.ts";
import { presence } from "./presence.ts";
import { Reminder } from "./reminder.ts";
import { declineDev, devDeclined, documentLanguage, documentsInEnglish, saveDocumentsInEnglish, saveWorkflow, workflowEnabled } from "./setting.ts";
import { sizeTaskTool } from "./size.ts";
import { integrateWorkTool } from "./integrateTool.ts";
import type { Integration } from "./integrateTool.ts";
import { PROBLEM_MESSAGE, drawProblem } from "./merging.ts";
import { startWorkTool, updateWorkTool } from "./tools.ts";
import type { ApprovedPlan, Move } from "./tools.ts";
import { listAllWorks, readRepository, rootOf } from "./worktree.ts";
import { texts } from "./texts.ts";

const COMMAND = "qode:workflow";
// Those of a task document, whose results say which work the session is on.
const TOOLS = [START_WORK_TOOL, UPDATE_WORK_TOOL];
// The ones that need the user and are not there in plan mode.
const WITH_USER = [...TOOLS, INTEGRATE_WORK_TOOL, REPORT_CHECK_TOOL];

// Where null's balloon comes out if null is not on screen: below the top bar.
const NO_NULL: Zone = { id: "null", row: 0, col: 0, width: 1, height: 1 };

// qode's way of working (ODD): some short rules in the prompt, the detail in skills, each
// request sized before anything changes, a task document for large work, with its branch and
// worktree, and /qode:work to continue it.
export function workflow(pi: ExtensionAPI) {
    presence(pi);
    const path = settingsPath();
    const rules = readRules();
    // The document of this session's work, and the move to do when the turn ends.
    let current: string | undefined;
    let pending: Move | undefined;
    // What the user asked to integrate, to do when the turn ends.
    let integration: Integration | undefined;
    // What the agent found checking an integration, to act on when the turn ends.
    let outcome: Outcome | undefined;
    let unfinished = false;
    let inProgress = false;
    // A work done in this turn, or being improved after: its branch is offered when it ends.
    let finished: string | undefined;
    let request = newRequest();
    // Approved in this turn and without its document yet.
    let approved: ApprovedPlan | undefined;
    let hasUI = false;
    const zones = new Map<string, Zone>();
    // What waits for the chat to open, on the cover.
    let chatIsOpen = true;
    let onOpen: (() => void) | undefined;

    const documents = () => documentLanguage(path, currentLanguage());

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        if (workflowEnabled(path)) {
            const language = documents() === "en" ? "English" : "the user's language";
            systemPromptOptions.sections["workflow"] =
                `${rules}\n\nWrite task documents in ${language}; quote the user's words as they wrote them.`;
        }
        // Read on each request, so that what is written counts from the next message. They are
        // the user's instructions: they also go with the workflow off.
        const own = userRulesSection();
        if (own) {
            systemPromptOptions.sections["user-rules"] = own;
        }
    });
    // Pi asks on starting and with /reload.
    pi.on("resources_discover", () => (workflowEnabled(path) ? { skillPaths: [SKILLS_FOLDER] } : undefined));

    // The tools need the user. Sizing changes nothing, so it is also there in plan mode; the
    // documents are not.
    function activate() {
        const isOn = hasUI && workflowEnabled(path);
        const active = pi.getActiveTools();
        const others = active.filter((name) => name !== SIZE_TOOL && !WITH_USER.includes(name));
        const wanted = [...others, ...(isOn ? [SIZE_TOOL] : []), ...(isOn && currentMode() !== "plan" ? WITH_USER : [])];
        if (wanted.length !== active.length) {
            pi.setActiveTools(wanted);
        }
    }
    pi.events.on(MODE_EVENT, activate);

    const hasUnfinished = (tasks: WorkDetails["tasks"]) => tasks.some((task) => task.status !== "completed");
    const isInProgress = (tasks: WorkDetails["tasks"]) => tasks.some((task) => task.status === "in_progress");

    function adopt({ name, tasks }: WorkDetails) {
        if (current === name && unfinished && !hasUnfinished(tasks)) {
            finished = name;
        }
        current = name;
        approved = undefined;
        unfinished = hasUnfinished(tasks);
        inProgress = isInProgress(tasks);
        // It stays so for this request after its last task is done: the commit comes later.
        if (unfinished) {
            request.documented = true;
        }
        pi.events.emit(WORK_EVENT, { tasks } satisfies WorkNotice);
    }

    // The work of the branch of the conversation, also after /resume, /fork and /tree.
    function recover(ctx: ExtensionContext) {
        current = undefined;
        unfinished = false;
        inProgress = false;
        for (const entry of ctx.sessionManager.getBranch().toReversed()) {
            const details =
                entry.type === "custom_message" && entry.customType === WORK_MESSAGE
                    ? entry.details
                    : entry.type === "message" && entry.message.role === "toolResult" && TOOLS.includes(entry.message.toolName)
                      ? entry.message.details
                      : undefined;
            const name = (details as WorkDetails | undefined)?.name;
            if (isName(name)) {
                current = name;
                const { tasks } = details as WorkDetails;
                unfinished = Array.isArray(tasks) && hasUnfinished(tasks);
                inProgress = Array.isArray(tasks) && isInProgress(tasks);
                return;
            }
        }
    }

    pi.on("message_start", (event) => {
        // qode asked for this check, and its fixes: no document to open for them.
        if (event.message.role === "custom" && event.message.customType === VERIFY_MESSAGE) {
            request = { documented: true };
        }
        // Each thing the user asks for is sized anew.
        if (event.message.role === "user") {
            request = newRequest();
        }
        // The message with which a work is resumed.
        if (event.message.role === "custom" && event.message.customType === WORK_MESSAGE) {
            const details = event.message.details as MessageDetails | undefined;
            if (details && isName(details.name) && Array.isArray(details.tasks)) {
                adopt(details);
            }
        }
    });

    const tools = {
        run: (command: string, args: string[], options: { cwd: string; timeout: number }) => pi.exec(command, args, options),
        documentLanguage: documents,
        today: () => new Date().toLocaleDateString("sv"),
        current: () => current,
        adopt,
        move: (move: Move) => {
            pending = move;
        },
        canVerify: () => pi.getActiveTools().includes(SUBAGENT_TOOL),
        asks: () => pi.events.emit(ASK_EVENT, undefined),
        approved: () => approved,
        dev: {
            declined: (project: string) => devDeclined(path, project),
            decline: (project: string) => declineDev(path, project),
            changed: (folder: string) => pi.events.emit(REPOSITORY_EVENT, folder),
        },
    };

    // A large task starts in plan mode, so that what the user approves is what gets written
    // down. Not to go on with a work half done, whose plan is already in its document.
    function sized(size: Size) {
        // Not lowered within a request: asking again would open what the large one keeps closed.
        if (request.size === "large" && size === "small") {
            return "kept";
        }
        request.size = size;
        if (size !== "large" || unfinished || request.documented) {
            return undefined;
        }
        if (approved) {
            return "approved";
        }
        if (currentMode() !== "plan") {
            pi.events.emit(PLAN_MODE_EVENT, undefined);
        }
        return currentMode() === "plan" ? "plan" : undefined;
    }
    pi.registerTool(sizeTaskTool(sized));
    pi.registerTool(startWorkTool(tools));
    pi.registerTool(updateWorkTool(tools));
    pi.registerTool(integrateWorkTool({ run: tools.run, integrate: (asked) => (integration = asked) }));
    pi.registerTool(reportCheckTool((found) => (outcome = found)));

    pi.on("tool_call", (event) => {
        // Anything else asked for in the same reply would run in the folder that is being left.
        if (pending) {
            return { block: true, reason: "The conversation is moving to the worktree. Stop now and go on there." };
        }
        if (integration || outcome) {
            return { block: true, reason: "qode takes it from here. Stop now." };
        }
        // Without the tool (no interface, or left out with --tools) it cannot be asked for, and
        // plan mode changes nothing anyway.
        if (currentMode() === "plan" || !pi.getActiveTools().includes(SIZE_TOOL) || !isChange(event.toolName, event.input)) {
            return undefined;
        }
        const reason = refusal(request, { unfinished, inProgress }, isCommit(event.toolName, event.input));
        return reason ? { block: true, reason } : undefined;
    });

    pi.on("tool_result", (event) => {
        if (event.toolName !== PLAN_TOOL) {
            return undefined;
        }
        const details = event.details as { approved?: unknown; steps?: string[] } | undefined;
        const text = (event.input as { plan?: unknown }).plan;
        if (!details?.approved || !details.steps || typeof text !== "string") {
            return undefined;
        }
        approved = { text, steps: details.steps };
        if (request.size !== "large") {
            return undefined;
        }
        const next = `This is a large task: open it now with ${START_WORK_TOOL}, and the plan goes into its document.`;
        return { content: [...event.content, { type: "text" as const, text: next }] };
    });

    // Pi only allows switching sessions from a command.
    pi.on("agent_settled", () => {
        // A plan left without a document is not the one of the next request.
        approved = undefined;
        if (pending) {
            pi.sendUserMessage(`/${WORK_COMMAND} ${MOVE}`, { expandPromptTemplates: true });
        } else if (outcome) {
            finished = undefined;
            pi.sendUserMessage(`/${WORK_COMMAND} ${CHECKED}`, { expandPromptTemplates: true });
        } else if (integration) {
            // Asked for: not offered once more on top.
            finished = undefined;
            const asked = integration;
            integration = undefined;
            const what = asked.kind === "release" ? RELEASE : `${INTEGRATE}${asked.into ?? "-"} ${asked.names.join(" ")}`;
            pi.sendUserMessage(`/${WORK_COMMAND} ${what}`, { expandPromptTemplates: true });
        } else if (finished && !unfinished && hasUI) {
            const done = finished;
            finished = undefined;
            pi.sendUserMessage(`/${WORK_COMMAND} ${FINISH}${done}`, { expandPromptTemplates: true });
        }
    });

    const drawMessage: MessageRenderer<MessageDetails> = (message, _options, theme) => {
        const t = texts().work;
        const details = message.details;
        const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
        const lines = [
            theme.fg("accent", theme.bold(t.resuming(escapeLine(details?.title || details?.name || "")))),
            ...(details?.folder
                ? [theme.fg("muted", t.moved(escapeLine(details.folder), escapeLine(details.branch ?? "")))]
                : []),
        ];
        box.addChild(new Text(lines.join("\n"), 0, 0));
        return box;
    };
    pi.registerMessageRenderer(WORK_MESSAGE, drawMessage);
    pi.registerMessageRenderer(FINISHED_MESSAGE, drawFinished);
    pi.registerMessageRenderer(PROBLEM_MESSAGE, drawProblem);
    pi.registerMessageRenderer(VERIFY_MESSAGE, drawVerify);

    // null says that there is a work half done, once, when qode.cli is opened.
    pi.events.on(ZONES_EVENT, (data) => {
        for (const zone of (data as ZonesNotice).zones) {
            zones.set(zone.id, zone);
        }
    });
    pi.events.on(CHAT_EVENT, (data) => {
        chatIsOpen = (data as ChatNotice).status === "open";
        if (chatIsOpen) {
            onOpen?.();
            onOpen = undefined;
        }
    });

    async function remind(ctx: ExtensionContext) {
        const works = listAllWorks(await readRepository(tools.run, ctx.cwd), await rootOf(tools.run, ctx.cwd));
        const work = works.find((candidate) => !isDone(candidate) && candidate.tasks.length > 0);
        if (!work || work.name === current) {
            return;
        }
        if (!chatIsOpen) {
            await new Promise<void>((follow) => (onOpen = follow));
        }
        // Not over a question, or over what is already being typed.
        if (ctx.ui.getEditorText() !== "" || !ctx.isIdle()) {
            return;
        }
        if (await say(ctx, work)) {
            pi.sendUserMessage(`/${WORK_COMMAND} ${work.name}`, { expandPromptTemplates: true });
        }
    }

    function say(ctx: ExtensionContext, work: Work) {
        const t = texts();
        const counter = t.counter(completedCount(work.tasks), work.tasks.length);
        let balloon: SpeechBubble;
        return ctx.ui.custom<boolean>(
            (tui, theme, _keys, terminate) =>
                (balloon = new SpeechBubble({
                    tui,
                    nullValue: () => zones.get("null") ?? zones.get("qode") ?? NO_NULL,
                    border: (text) => theme.fg("borderAccent", text),
                    content: new Reminder(() => texts().reminder.says(escapeLine(work.title || work.name), counter), theme, terminate),
                })),
            {
                overlay: true,
                overlayOptions: () => balloon.options,
                blocked: { kind: "question", message: t.reminder.resume },
            },
        );
    }

    pi.on("session_start", (event, ctx) => {
        hasUI = ctx.hasUI;
        pending = undefined;
        integration = undefined;
        outcome = undefined;
        approved = undefined;
        finished = undefined;
        request = newRequest();
        recover(ctx);
        activate();
        // The first run has the welcome tour, and there is nothing half done yet.
        if (event.reason === "startup" && ctx.mode === "tui" && workflowEnabled(path) && readSetting(path, "tourSeen") === true) {
            // Without waiting: pi waits for this handler before showing the session.
            void remind(ctx).catch(() => {});
        }
    });
    pi.on("session_tree", (_e, ctx) => recover(ctx));

    function change(save: () => void, done: string, ctx: ExtensionCommandContext) {
        try {
            save();
            activate();
            ctx.ui.notify(done, "info");
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(texts().unsaved(escapeLine(reason)), "error");
        }
    }

    const work = workCommand(
        pi,
        tools.run,
        () => {
            const move = pending;
            pending = undefined;
            return move;
        },
        (name) => {
            finished = name;
        },
        () => {
            const found = outcome;
            outcome = undefined;
            return found;
        },
    );

    function register() {
        work();
        pi.registerCommand(COMMAND, {
            description: texts().description,
            handler: async (args, ctx) => {
                const t = texts();
                const turn = (on: boolean) => change(() => saveWorkflow(path, on), on ? t.enabled : t.disabled, ctx);
                const write = (en: boolean) =>
                    change(() => saveDocumentsInEnglish(path, en), en ? t.english : t.mine, ctx);
                const options: Record<string, [string, () => void]> = {
                    on: [t.activate, () => turn(true)],
                    off: [t.disable, () => turn(false)],
                    "docs en": [t.inEnglish, () => write(true)],
                    "docs auto": [t.inMine, () => write(false)],
                };
                const value = args.trim().toLowerCase().replace(/\s+/g, " ");
                if (value) {
                    const option = Object.hasOwn(options, value) ? options[value] : undefined;
                    if (option) {
                        option[1]();
                    } else {
                        ctx.ui.notify(t.unknown(escapeLine(value)), "error");
                    }
                    return;
                }
                // Only what would change something.
                const isActive = workflowEnabled(path);
                const inEnglish = documentsInEnglish(path);
                const offered = [options[isActive ? "off" : "on"]!, options[inEnglish ? "docs auto" : "docs en"]!];
                const reply = await ctx.ui.select(
                    `${t.title}\n${t.now(isActive, inEnglish)}`,
                    offered.map(([label]) => label),
                );
                offered.find(([label]) => label === reply)?.[1]();
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
