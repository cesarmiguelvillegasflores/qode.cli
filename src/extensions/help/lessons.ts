import type { State, Screen } from "./state.ts";
import type { TopicId } from "./texts.ts";
import { lessonTexts } from "./lesson-texts.ts";

// Lo que se sabe del usuario y que cambia lo que dice null.
export interface Info {
    model?: string;
    provider?: string;
    // Si el modelo deja elegir cuánto piensa.
    reasons: boolean;
    // Los comandos de las skills («skill:nombre») y de las plantillas.
    skills: string[];
    templates: string[];
    // La última herramienta que usó el agente (o que pide permiso).
    tool?: string;
    // Las teclas de Pi, que el usuario puede cambiar.
    keys: { model: string };
}

export interface LessonStep {
    text: (info: Info, status: State) => string;
    // Lo que señala: una zona (src/comun/zonas.ts). Si termina en «:», la
    // primera cuyo id empieza así, como «comando:skill:».
    zone?: string;
    // Cuándo está hecho, según lo que se ve y lo que ya hizo el usuario. Sin
    // condición, el paso es de explicar y sigue con Enter.
    done?: (status: State) => boolean;
    // Si tiene sentido al llegar a él: un paso que cuenta lo que pasó tras
    // algo que el usuario se saltó, no se muestra.
    onlyIf?: (status: State) => boolean;
    // Las pantallas en las que tiene sentido lo que dice (por defecto, el
    // chat). En otra, null comenta esa pantalla (reacciones.ts).
    onScreens?: readonly Screen[];
}

export interface Lesson {
    // Necesita al agente, y por tanto un modelo.
    needsModel: boolean;
    steps: LessonStep[];
}

type Texts = ReturnType<typeof lessonTexts>;
type Value = string | ((info: Info, status: State) => string);

// Un paso que dice `elegir(textos)`, en el idioma de cuando se dibuja.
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

// Mientras se ve una pantalla, el paso que la explica; al cerrarla, está hecho.
const meanwhile = (screen: Screen) => ({
    done: (e: State) => e.screen !== screen,
    onScreens: [screen],
});

// El guion de cada tema. Termina siempre en el cierre.
export function createLesson(topic: TopicId, info: Info): Lesson {
    const without = (steps: LessonStep[]): Lesson => ({ needsModel: false, steps: [...steps, closing] });
    const forModel = (steps: LessonStep[]): Lesson => ({ needsModel: true, steps: [...steps, closing] });
    switch (topic) {
        case "agent":
            return forModel([
                step((t) => t.agent.what),
                step((t) => t.agent.chat, { zone: "editor", done: (e) => e.history.sending() }),
                // Si se lo saltó; si luego escribe, sigue con lo que hace el
                // agente, que va detrás.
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
                // En auto no preguntaría, y en plan no podría crear el archivo.
                step((t) => t.tools.manual, { zone: "mode", done: (e) => e.mode === "manual" }),
                step((t) => t.tools.ask, { zone: "editor", done: (e) => e.history.sending() }),
                // Si el agente responde sin pedir permiso, no hay nada que explicar.
                step((t) => t.tools.waiting, {
                    onlyIf: (e) => e.history.sending(),
                    done: (e) => e.history.saw("permission") || e.history.replyAfterSend(),
                }),
                step((t) => t.tools.permission, meanwhile("permission")),
                step((t) => t.tools.end),
            ]);
        case "workflow":
            return without([
                step((t) => t.workflow.what),
                step((t) => t.workflow.small),
                step((t) => t.workflow.large),
                step((t) => t.workflow.closing),
                step((t) => t.workflow.turnOff, { zone: "editor" }),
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
                // Con el menú abierto señala la skill elegida; si se cerró sin
                // elegir, pide abrirlo otra vez.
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
                // Sin servidores, /mcp solo avisa y no abre ninguna lista.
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
