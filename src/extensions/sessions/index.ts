import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { SESSIONS_KEY } from "../../shared/shortcuts.ts";
import { execute } from "../../shared/run.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { scrollX } from "../../shared/side.ts";
import { SHOW_SESSIONS_EVENT, firstMessageOf, sessionTitle } from "../../shared/session.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { summarize } from "./sessions.ts";
import type { Session } from "./sessions.ts";
import { texts } from "./texts.ts";
import { VIEW_WIDTH, View } from "./view.ts";
import type { Selection } from "./view.ts";

const COMMAND = "qode:sessions";
// Lo que recibe el comando para empezar una, en vez del id de otra.
const NEW = "new";

const reasonOf = (error: unknown) => escapeLine(error instanceof Error ? error.message : String(error));

// Las sesiones del proyecto en un panel centrado, para abrir otra o cambiarles el
// nombre: /qode:sessions, Alt+R o un clic en la sesión del panel STATS.
export function sessions(pi: ExtensionAPI) {
    let isOpen = false;
    let context: ExtensionContext | undefined;

    async function open(ctx: ExtensionContext) {
        if (isOpen) {
            return;
        }
        if (ctx.mode !== "tui") {
            ctx.ui.notify(texts().interactiveOnly, "warning");
            return;
        }
        isOpen = true;
        let selectionMade: Selection | undefined;
        try {
            selectionMade = await choose(ctx);
        } catch (error) {
            ctx.ui.notify(texts().failure(reasonOf(error)), "error");
        } finally {
            isOpen = false;
        }
        if (selectionMade) {
            go(ctx, selectionMade);
        }
    }

    async function choose(ctx: ExtensionContext) {
        const savedOnes = await listItems(ctx);
        const { sessionManager } = ctx;
        const now = Date.now();
        const name = sessionManager.getSessionName();
        const current = {
            id: sessionManager.getSessionId(),
            path: sessionManager.getSessionFile() ?? "",
            ...(name !== undefined && { name }),
            firstMessageText: sessionTitle(undefined, firstMessageOf(sessionManager.getEntries()) ?? ""),
        };
        const currentTui = getTui(ctx);
        // Fuera del borde del panel se ve la conversación.
        makeTransparent(currentTui);
        return ctx.ui.custom<Selection | undefined>(
            (tui, theme, _keys, terminate) => {
                const editor = findContainer(tui)?.children.find(isEditor);
                return new View({
                    sessions: summarize(savedOnes, current, now),
                    now,
                    onChoose: terminate,
                    rename: (session, added) => rename(ctx, session, added),
                    theme,
                    terminalRows: () => tui.terminal.rows,
                    border: (text) => editor?.borderColor?.(text) ?? text,
                    close: () => terminate(undefined),
                });
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: VIEW_WIDTH,
                    visible: noQuestions(currentTui),
                    // Durante una lección de la ayuda, null va a su izquierda.
                    offsetX: scrollX(VIEW_WIDTH, currentTui.terminal.columns),
                },
            },
        );
    }

    function rename(ctx: ExtensionContext, session: Session, name: string) {
        try {
            if (session.current) {
                pi.setSessionName(name);
            } else {
                // Como /resume.
                SessionManager.open(session.path).appendSessionInfo(name);
            }
            return true;
        } catch (error) {
            ctx.ui.notify(texts().rename.failure(reasonOf(error)), "error");
            return false;
        }
    }

    function go(ctx: ExtensionContext, selectionMade: Selection) {
        if (selectionMade.kind === "all") {
            const editor = findContainer(getTui(ctx))?.children.find(isEditor);
            if (editor) {
                void execute(editor, "resume");
            }
        } else if (selectionMade.kind === "new" || !selectionMade.session.current) {
            // Pi solo deja cambiar de sesión desde un comando.
            const target = selectionMade.kind === "new" ? NEW : selectionMade.session.id;
            pi.sendUserMessage(`/${COMMAND} ${target}`, { expandPromptTemplates: true });
        }
    }

    async function switchTo(id: string, ctx: ExtensionCommandContext) {
        const t = texts();
        if (id === ctx.sessionManager.getSessionId()) {
            ctx.ui.notify(t.alreadyThere, "info");
            return;
        }
        const target = id === NEW ? undefined : (await listItems(ctx)).find((candidate) => candidate.id === id);
        if (id !== NEW && !target) {
            ctx.ui.notify(t.noSession(escapeLine(id)), "warning");
            return;
        }
        await (target ? ctx.switchSession(target.path) : ctx.newSession());
    }

    // Pi detiene al agente al cambiar de sesión, sin avisar. Pasan por aquí el panel, /new,
    // /clear y /resume.
    pi.on("session_before_switch", async (_e, ctx) => {
        if (ctx.mode !== "tui" || ctx.isIdle()) {
            return undefined;
        }
        // Con `confirm`, las respuestas saldrían siempre en inglés.
        const { title, detail, yes, no } = texts().changing;
        if ((await ctx.ui.select(`${title}\n\n${detail}`, [yes, no])) === yes) {
            return undefined;
        }
        // /new y /resume ya quitaron el indicador de que trabaja.
        ctx.ui.setWorkingVisible(true);
        return { cancel: true };
    });

    pi.events.on(SHOW_SESSIONS_EVENT, () => {
        // Con un clic se puede pedir también durante una pregunta.
        if (context && noQuestions(getTui(context))()) {
            void open(context);
        }
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        context = ctx;
        const tui = getTui(ctx);
        ctx.ui.onTerminalInput((data) => {
            // En los menús las teclas son suyas.
            if (
                !matchesKey(data, SESSIONS_KEY) ||
                isKeyRelease(data) ||
                !isEditor(focusedComponent(tui))
            ) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void open(ctx);
            }
            return { consume: true };
        });
    });

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().description,
            handler: async (args, ctx) => {
                const which = args.trim();
                await (which === "" ? open(ctx) : switchTo(which, ctx));
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}

// Las de este proyecto, de la más reciente a la más antigua.
function listItems({ cwd, sessionManager }: ExtensionContext) {
    // Con --no-session no hay carpeta: valen las guardadas de otras veces.
    return SessionManager.list(cwd, sessionManager.getSessionDir() || undefined);
}
