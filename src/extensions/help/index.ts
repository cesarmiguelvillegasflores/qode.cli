import { readFileSync } from "node:fs";
import { keyText } from "@earendil-works/pi-coding-agent";
import type { MessageRenderer, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Box, Text, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { fromOldSession } from "../../shared/legacy.ts";
import { HELP_SHORTCUT, keyName } from "../../shared/shortcuts.ts";
import { LANGUAGE_EVENT, currentLanguage } from "../../shared/language.ts";
import { reserveLeft, scrollX } from "../../shared/side.ts";
import { createUserRules, guidePath, guideText } from "../../shared/guides.ts";
import type { GuideId } from "../../shared/guides.ts";
import { ADDONS_EVENT, DOCS_EVENT } from "../../shared/screens.ts";
import type { AddonsNotice, DocsNotice } from "../../shared/screens.ts";
import { EDIT_EVENT } from "../../shared/files.ts";
import type { EditNotice } from "../../shared/files.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { SpeechBubble } from "../../shared/null/bubble.ts";
import { RESERVED_BESIDE } from "../../shared/null/scene.ts";
import { poseZone } from "../../shared/null/motion.ts";
import type { Pose } from "../../shared/null/motion.ts";
import { escapeText, escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { COMMAND_EVENT } from "../../shared/command.ts";
import type { CommandNotice } from "../../shared/command.ts";
import { PERMISSION_EVENT } from "../../shared/permission.ts";
import type { PermissionNotice } from "../../shared/permission.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../shared/zones.ts";
import type { ChatNotice, NullNotice, ZonesNotice, ChatStatus, NullPlace, Zone } from "../../shared/zones.ts";
import { Talk } from "./talk.ts";
import type { Selection } from "./talk.ts";
import { Classroom } from "./classroom.ts";
import type { Done } from "./state.ts";
import { createLesson } from "./lessons.ts";
import type { Info } from "./lessons.ts";
import { createQuestion } from "./question.ts";
import { isHelpKey } from "./key.ts";
import { PARENT, TOPICS, findTopic, options, searchable } from "./topics.ts";
import type { MenuId, Option } from "./topics.ts";
import { Reader, READER_WIDTH } from "./reader.ts";
import { texts } from "./texts.ts";
import type { TopicId } from "./texts.ts";

// The type of the messages the help sends to the model.
export const MESSAGE_TYPE = "qode-help";

// What is kept with the message to draw it without the prompt. Old sessions may have lessons
// ("topic") sent to the model.
export interface Details {
    kind: "topic" | "question";
    // The question (or the topic's title), in the language of when it was sent.
    text: string;
}

// Without a session signed in, pi sets a filler model with provider "unknown".
export function hasModel(ctx: Pick<ExtensionContext, "model">) {
    return ctx.model !== undefined && ctx.model.provider !== "unknown";
}

// Where the balloon comes out if null is not on screen: below the top bar.
const NO_NULL: Zone = { id: "null", row: 0, col: 0, width: 1, height: 1 };

// Help with null: with Ctrl+H or /help a balloon with the topics (talk.ts) comes out of null,
// wherever it is. On choosing one, null goes from there to give the lesson in person over the
// screen (classroom.ts); a free question is answered by the user's model.
export function help(pi: ExtensionAPI) {
    const zonesByOrigin = new Map<string, Zone[]>();
    let classroom: Classroom | undefined;
    let info: Info | undefined;
    let opened = false;
    let chat: ChatStatus = "open";
    // What waits for null to arrive next to the chat.
    let onOpen: (() => void)[] = [];

    pi.events.on(CHAT_EVENT, (data) => {
        chat = (data as ChatNotice).status;
        if (chat === "open") {
            const isWaiting = onOpen;
            onOpen = [];
            isWaiting.forEach((follow) => follow());
        }
    });
    pi.events.on(ZONES_EVENT, (data) => {
        const { origin, zones } = data as ZonesNotice;
        zonesByOrigin.set(origin, zones);
    });

    function readInfo(ctx: ExtensionContext): Info {
        const commands = pi.getCommands();
        const model = hasModel(ctx) ? ctx.model : undefined;
        const key = (action: Parameters<typeof keyText>[0], command: string) => {
            const text = keyText(action);
            return text === "" ? command : keyName(text);
        };
        return {
            ...(model && { model: model.id, provider: model.provider }),
            reasons: model?.reasoning === true,
            skills: commands.filter(({ source }) => source === "skill").map(({ name }) => name),
            templates: commands.filter(({ source }) => source === "prompt").map(({ name }) => name),
            keys: {
                model: key("app.model.select", "/model"),
            },
        };
    }

    function needsModel(ctx: ExtensionContext, topic: TopicId) {
        return createLesson(topic, readInfo(ctx)).needsModel;
    }

    const announce = (place: NullPlace) =>
        pi.events.emit(NULL_EVENT, { place } satisfies NullNotice);

    // A zone by its id, or the first one starting with it if it ends in ":". Those of the start
    // screen are no good: they scroll with the conversation.
    function findZone(id: string): Zone | undefined {
        const matches = (zone: Zone) => (id.endsWith(":") ? zone.id.startsWith(id) : zone.id === id);
        for (const [origin, zones] of zonesByOrigin) {
            if (origin === "start") {
                continue;
            }
            const zone = zones.find(matches);
            if (zone) {
                return zone;
            }
        }
        return undefined;
    }

    // Its place next to the chat or, if it does not fit, the bar's title.
    const home = () => findZone("null") ?? findZone("qode");

    // null in miniature and, if the chat is taller than it, those rows too: a balloon coming
    // out of there does not cover what is being typed.
    function besideChat(): Zone | undefined {
        const mini = findZone("null");
        if (!mini) {
            return undefined;
        }
        const row = Math.min(mini.row, findZone("editor")?.row ?? mini.row);
        return { ...mini, row, height: mini.row + mini.height - row };
    }

    function startLesson(ctx: ExtensionContext, topic: TopicId) {
        // If null is out because of the previous one, it goes on from where it is.
        const from: Pose | undefined = classroom?.returning ? undefined : classroom?.pose;
        classroom?.close();
        const tui = getTui(ctx);
        info = readInfo(ctx);
        // Menus shift right so null fits beside them.
        reserveLeft(RESERVED_BESIDE);
        const created: Classroom = new Classroom({
            tui,
            topic: () => ctx.ui.theme,
            lesson: createLesson(topic, info),
            info,
            zone: findZone,
            home,
            besideChat,
            ...(from && { from }),
            announce,
            agentStopped: () => ctx.isIdle(),
            onFinish: () => {
                if (classroom === created) {
                    classroom = undefined;
                    info = undefined;
                    reserveLeft(0);
                }
            },
        });
        classroom = created;
    }

    function askQuestion(text: string, ctx: ExtensionContext) {
        pi.sendMessage<Details>(
            {
                customType: MESSAGE_TYPE,
                content: createQuestion(text, currentLanguage()),
                display: true,
                details: { kind: "question", text },
            },
            // With the agent working, it arrives when it finishes.
            { triggerTurn: true, deliverAs: ctx.isIdle() ? "steer" : "followUp" },
        );
    }

    // What was chosen in the talk, or nothing if it was closed. With a lesson under way, null
    // is out: it starts the new one from there, continues the one it was on or, if that had
    // ended or the question is for the model, goes back to its place.
    function handleEvent(selectionMade: Selection | undefined, ctx: ExtensionContext) {
        if (selectionMade?.kind === "topic") {
            startLesson(ctx, selectionMade.id);
        } else if (selectionMade || classroom?.inClosing) {
            // A question, something to read or the user's own things: null goes back to its place.
            classroom?.terminate();
        } else {
            classroom?.talk();
        }
        if (selectionMade?.kind === "question") {
            askQuestion(selectionMade.text, ctx);
        } else if (selectionMade?.kind === "my-rules") {
            openRules(ctx);
        } else if (selectionMade?.kind === "guide") {
            void readGuide(ctx, selectionMade.id);
        } else if (selectionMade?.kind === "doc") {
            const { page, section } = selectionMade;
            pi.events.emit(DOCS_EVENT, {
                ...(page !== undefined && { page }),
                ...(section !== undefined && { section }),
            } satisfies DocsNotice);
        } else if (selectionMade?.kind === "addons") {
            pi.events.emit(ADDONS_EVENT, { section: selectionMade.section } satisfies AddonsNotice);
        }
    }

    // In qode's editor, or in the user's if they prefer it. The first time, with what it is for.
    function openRules(ctx: ExtensionContext) {
        try {
            const path = createUserRules(texts().rulesTemplate);
            pi.events.emit(EDIT_EVENT, { path } satisfies EditNotice);
        } catch (error) {
            ctx.ui.notify(escapeLine(error instanceof Error ? error.message : String(error)), "error");
        }
    }

    // A guide, in the user's language, only to be read. On closing it, the list again.
    async function readGuide(ctx: ExtensionContext, id: GuideId) {
        let text: string;
        try {
            text = guideText(readFileSync(guidePath(id, currentLanguage()), "utf8"));
        } catch (error) {
            ctx.ui.notify(escapeLine(error instanceof Error ? error.message : String(error)), "error");
            return;
        }
        const current = getTui(ctx);
        makeTransparent(current);
        await ctx.ui.custom<void>(
            (tui, theme, _keys, terminate) =>
                new Reader({
                    title: texts().guides[id],
                    note: texts().readOnly,
                    help: texts().readingHelp,
                    text,
                    theme,
                    terminalRows: () => tui.terminal.rows,
                    redraw: () => tui.requestRender(),
                    close: () => terminate(),
                }),
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: READER_WIDTH,
                    visible: noQuestions(current),
                    offsetX: scrollX(READER_WIDTH, current.terminal.columns),
                },
            },
        );
        await open(ctx, { menu: "guides", picked: id });
    }

    // Where the balloon comes out of: null, next to the chat or floating in a lesson.
    function nullValue() {
        const pose = classroom?.pose;
        return pose ? poseZone(pose) : (besideChat() ?? home() ?? NO_NULL);
    }

    async function open(ctx: ExtensionContext, start?: { menu: MenuId; picked?: Option["id"] }) {
        if (opened) {
            return;
        }
        opened = true;
        try {
            // From the cover, null is still travelling to the chat.
            if (chat !== "open") {
                await new Promise<void>((follow) => onOpen.push(follow));
            }
            if (classroom?.returning) {
                classroom.close();
            } else {
                classroom?.silence();
            }
            let balloon: SpeechBubble;
            const selectionMade = await ctx.ui.custom<Selection | undefined>(
                (tui, theme, _keys, terminate) =>
                    (balloon = new SpeechBubble({
                        tui,
                        nullValue,
                        border: (text) => theme.fg("borderAccent", text),
                        content: new Talk({
                            options,
                            searchable,
                            start,
                            theme,
                            hasModel: () => hasModel(ctx),
                            needsModel: (topic) => needsModel(ctx, topic),
                            environment: process.env,
                            onChoose: terminate,
                            close: () => terminate(undefined),
                        }),
                    })),
                {
                    overlay: true,
                    overlayOptions: () => balloon.options,
                    blocked: { kind: "question", message: texts().greeting },
                },
            );
            handleEvent(selectionMade, ctx);
        } finally {
            opened = false;
        }
    }

    function register() {
        pi.registerCommand("help", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const written = prefix.trim().toLowerCase();
                const all = [
                    ...TOPICS.map(({ id }) => ({ id, title: texts().topics[id].title })),
                    ...Object.entries(texts().menus).map(([id, title]) => ({ id, title })),
                ];
                // Once complete it is not suggested: Enter would accept the suggestion instead
                // of running the command. Nor when it is also the start of another: `context`
                // and `context-files`.
                const matches = all.some(({ id }) => id === written) ? [] : all.filter(({ id }) => id.startsWith(written));
                const topics = matches.map(({ id, title }) => ({ value: id, label: id, description: title }));
                return topics.length > 0 ? topics : null;
            },
            handler: async (args, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(texts().interactiveOnly, "error");
                    return;
                }
                const written = args.trim().toLowerCase();
                if (written === "") {
                    await open(ctx);
                    return;
                }
                if (Object.hasOwn(PARENT, written)) {
                    await open(ctx, { menu: written as MenuId });
                    return;
                }
                if (written === "my-rules") {
                    openRules(ctx);
                    return;
                }
                const topic = findTopic(written);
                if (!topic) {
                    ctx.ui.notify(
                        texts().unknown(escapeLine(written), [...TOPICS.map(({ id }) => id), ...Object.keys(texts().menus)].join(", ")),
                        "error",
                    );
                } else if (needsModel(ctx, topic.id) && !hasModel(ctx)) {
                    ctx.ui.notify(texts().noModel, "warning");
                } else {
                    startLesson(ctx, topic.id);
                }
            },
        });
    }

    register();
    pi.events.on(LANGUAGE_EVENT, register);

    // In the chat, a card instead of the whole prompt; with Ctrl+O what the model received is
    // seen.
    const drawCard: MessageRenderer<Details> = (message, { expanded }, theme) => {
        const t = texts();
        const details = fromOldSession(message.details);
        const label = details?.kind === "topic" ? t.lesson : t.question;
        const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
        box.addChild(
            new Text(
                theme.fg("accent", theme.bold(`null · ${label}`)) +
                    theme.fg("text", `  ${escapeText(details?.text ?? "")}`),
                0,
                0,
            ),
        );
        if (expanded && typeof message.content === "string") {
            box.addChild(new Text(theme.fg("dim", escapeText(message.content)), 0, 1));
        }
        return box;
    };
    pi.registerMessageRenderer(MESSAGE_TYPE, drawCard);
    // What sessions saved before the code moved to English call it.
    pi.registerMessageRenderer("qode-ayuda", drawCard);

    // What the user does outside the chat also moves the lesson.
    const pointAt = (done: Done) => classroom?.pointAt(done);
    pi.on("model_select", (event) => {
        if (info) {
            info.model = event.model.id;
            info.provider = event.model.provider;
        }
        pointAt({ kind: "model" });
    });
    pi.on("thinking_level_select", () => pointAt({ kind: "reasoning" }));
    pi.events.on(PERMISSION_EVENT, (data) => {
        const { status, tool } = data as PermissionNotice;
        if (info && status === "question") {
            info.tool = tool;
        }
        classroom?.ask(status === "question");
    });
    pi.on("tool_execution_start", (event) => {
        if (info) {
            info.tool = event.toolName;
        }
    });
    pi.on("agent_end", () => pointAt({ kind: "reply" }));
    pi.events.on(COMMAND_EVENT, (data) => classroom?.command((data as CommandNotice).name));
    // /new, /resume, /fork and /reload remove the overlays: the lesson ends.
    pi.on("session_shutdown", () => classroom?.close());

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((data) => {
            // With the talk open, the keys are its own.
            if (!opened && classroom?.opened && !isKeyRelease(data) && matchesKey(data, HELP_SHORTCUT)) {
                const focusTarget = focusedComponent(getTui(ctx));
                // A 0x08 from an old terminal is Backspace unless the keyboard is on null or
                // the chat is empty: in a menu it is not known.
                const isFree = classroom.controlling || (isEditor(focusTarget) && focusTarget.getText() === "");
                if (isHelpKey(data, isFree, process.env)) {
                    if (!isKeyRepeat(data)) {
                        if (classroom.inClosing) {
                            // "Press Ctrl+H to learn something else".
                            void open(ctx);
                        } else {
                            // During the lesson, passes the keyboard from qode.cli to null or
                            // gives it back, also with a menu open.
                            classroom.toggleControl();
                        }
                    }
                    return { consume: true };
                }
            }
            const ofLesson = classroom?.key(data);
            if (ofLesson) {
                return ofLesson;
            }
            if (isKeyRelease(data) || !matchesKey(data, HELP_SHORTCUT)) {
                return undefined;
            }
            // In pi's selectors the key keeps its function.
            const editor = focusedComponent(getTui(ctx));
            // With the editor written in, a 0x08 from an old terminal is Backspace.
            if (!isEditor(editor) || !isHelpKey(data, editor.getText() === "", process.env)) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void open(ctx);
            }
            return { consume: true };
        });
    });
}
