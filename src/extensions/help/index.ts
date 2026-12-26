import { keyText } from "@earendil-works/pi-coding-agent";
import type { MessageRenderer, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Box, Text, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { fromOldSession } from "../../shared/legacy.ts";
import { HELP_SHORTCUT, keyName } from "../../shared/shortcuts.ts";
import { LANGUAGE_EVENT, currentLanguage } from "../../shared/language.ts";
import { reserveLeft } from "../../shared/side.ts";
import { SpeechBubble } from "../../shared/null/bubble.ts";
import { RESERVED_BESIDE } from "../../shared/null/scene.ts";
import { poseZone } from "../../shared/null/motion.ts";
import type { Pose } from "../../shared/null/motion.ts";
import { escapeText, escapeLine } from "../../shared/text.ts";
import { focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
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
import { TOPICS, findTopic, options } from "./topics.ts";
import { texts } from "./texts.ts";
import type { TopicId } from "./texts.ts";

// El tipo de los mensajes que la ayuda envía al modelo.
export const MESSAGE_TYPE = "qode-help";

// Lo que se guarda con el mensaje para dibujarlo sin el prompt. Las sesiones
// antiguas pueden tener lecciones («tema») enviadas al modelo.
export interface Details {
    kind: "topic" | "question";
    // La pregunta (o el título del tema), en el idioma de cuando se envió.
    text: string;
}

// Sin sesión iniciada Pi pone un modelo de relleno con proveedor «unknown».
export function hasModel(ctx: Pick<ExtensionContext, "model">) {
    return ctx.model !== undefined && ctx.model.provider !== "unknown";
}

// Donde sale el globo si null no está en pantalla: bajo la barra superior.
const NO_NULL: Zone = { id: "null", row: 0, col: 0, width: 1, height: 1 };

// Ayuda con null: con Ctrl+H o /help sale de null, esté donde esté, un globo
// con los temas (charla.ts). Al elegir uno, null va desde ahí a dar la lección
// en persona sobre la pantalla (clase.ts); una pregunta libre la responde el
// modelo del usuario.
export function help(pi: ExtensionAPI) {
    const zonesByOrigin = new Map<string, Zone[]>();
    let classroom: Classroom | undefined;
    let info: Info | undefined;
    let opened = false;
    let chat: ChatStatus = "open";
    // Lo que espera a que null llegue junto al chat.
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

    // Una zona por su id, o la primera que empieza por él si termina en «:».
    // Las del inicio no sirven: se desplazan con la conversación.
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

    // Su sitio junto al chat o, si no cabe, el título de la barra.
    const home = () => findZone("null") ?? findZone("qode");

    // null en miniatura y, si el chat es más alto que él, también esas filas:
    // un globo que salga de ahí no tapa lo que se escribe.
    function besideChat(): Zone | undefined {
        const mini = findZone("null");
        if (!mini) {
            return undefined;
        }
        const row = Math.min(mini.row, findZone("editor")?.row ?? mini.row);
        return { ...mini, row, height: mini.row + mini.height - row };
    }

    function startLesson(ctx: ExtensionContext, topic: TopicId) {
        // Si null está fuera por la anterior, sigue desde donde está.
        const from: Pose | undefined = classroom?.returning ? undefined : classroom?.pose;
        classroom?.close();
        const tui = getTui(ctx);
        info = readInfo(ctx);
        // Los menús se corren a la derecha para que null quepa a su lado.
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
            // Con el agente trabajando, llega cuando termine.
            { triggerTurn: true, deliverAs: ctx.isIdle() ? "steer" : "followUp" },
        );
    }

    // Lo elegido en la charla, o nada si se cerró. Con una lección en marcha,
    // null está fuera: empieza la nueva desde ahí, sigue la que estaba o, si ya
    // había terminado o la pregunta es para el modelo, vuelve a su sitio.
    function handleEvent(selectionMade: Selection | undefined, ctx: ExtensionContext) {
        if (selectionMade?.kind === "topic") {
            startLesson(ctx, selectionMade.id);
        } else if (selectionMade || classroom?.inClosing) {
            classroom?.terminate();
        } else {
            classroom?.talk();
        }
        if (selectionMade?.kind === "question") {
            askQuestion(selectionMade.text, ctx);
        }
    }

    // De dónde sale el globo: de null, junto al chat o flotando en una lección.
    function nullValue() {
        const pose = classroom?.pose;
        return pose ? poseZone(pose) : (besideChat() ?? home() ?? NO_NULL);
    }

    async function open(ctx: ExtensionContext) {
        if (opened) {
            return;
        }
        opened = true;
        try {
            // Desde la portada, null aún viaja hasta el chat.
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
                            options: options(),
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
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
                // Nor when it is also the start of another: `context` and `context-files`.
                const matches = TOPICS.some(({ id }) => id === written) ? [] : TOPICS.filter(({ id }) => id.startsWith(written));
                const topics = matches.map(({ id }) => ({ value: id, label: id, description: texts().topics[id].title }));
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
                const topic = findTopic(written);
                if (!topic) {
                    ctx.ui.notify(
                        texts().unknown(escapeLine(written), TOPICS.map(({ id }) => id).join(", ")),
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

    // En el chat, una tarjeta en vez del prompt entero; con Ctrl+O se ve lo
    // que recibió el modelo.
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

    // Lo que hace el usuario fuera del chat también mueve la lección.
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
    // /new, /resume, /fork y /reload quitan los overlays: la lección termina.
    pi.on("session_shutdown", () => classroom?.close());

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((data) => {
            // Con la charla abierta, las teclas son suyas.
            if (!opened && classroom?.opened && !isKeyRelease(data) && matchesKey(data, HELP_SHORTCUT)) {
                const focusTarget = focusedComponent(getTui(ctx));
                // Un 0x08 de una terminal antigua es Retroceso salvo con el
                // teclado en null o el chat vacío: en un menú no se sabe.
                const isFree = classroom.controlling || (isEditor(focusTarget) && focusTarget.getText() === "");
                if (isHelpKey(data, isFree, process.env)) {
                    if (!isKeyRepeat(data)) {
                        if (classroom.inClosing) {
                            // «Pulsa Ctrl+H para aprender otra cosa».
                            void open(ctx);
                        } else {
                            // Durante la lección, pasa el teclado de qode.cli
                            // a null o se lo devuelve, también con un menú abierto.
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
            // En los selectores de Pi la tecla conserva su función.
            const editor = focusedComponent(getTui(ctx));
            // Con el editor escrito, un 0x08 de una terminal antigua es Retroceso.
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
