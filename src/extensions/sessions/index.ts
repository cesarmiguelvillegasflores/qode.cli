import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { abbreviateFolder } from "../../shared/folder.ts";
import type { Run } from "../../shared/git.ts";
import { SESSIONS_KEY } from "../../shared/shortcuts.ts";
import { execute } from "../../shared/run.ts";
import { JUMP_EVENT } from "../../shared/live.ts";
import type { JumpNotice, LiveSession } from "../../shared/live.ts";
import { projectOf } from "../../shared/profiles.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { scrollX } from "../../shared/side.ts";
import { SHOW_SESSIONS_EVENT, customFolder, firstMessageOf, sessionTitle } from "../../shared/session.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { presence } from "./presence.ts";
import { listProject } from "./project.ts";
import { jumpArguments, tmuxOf, windowArguments } from "./tmux.ts";
import { summarize } from "./sessions.ts";
import type { Saved } from "./project.ts";
import type { Session } from "./sessions.ts";
import { texts } from "./texts.ts";
import { VIEW_WIDTH, View } from "./view.ts";
import type { Selection } from "./view.ts";

const COMMAND = "qode:sessions";
// What the command receives to start one, instead of another's id.
const NEW = "new";
// The message left in a conversation brought out of a deleted worktree.
const MOVED = "qode:moved";

const reasonOf = (error: unknown) => escapeLine(error instanceof Error ? error.message : String(error));

// The project's sessions in a centered panel, to open another or rename them: /qode:sessions,
// Alt+R or a click on the session in the STATS panel.
export function sessions(pi: ExtensionAPI) {
    const here = presence(pi);
    let isOpen = false;
    let context: ExtensionContext | undefined;

    // This project's, in every working copy, from newest to oldest.
    function listItems(ctx: ExtensionContext) {
        const run: Run = (command, args, options) => pi.exec(command, args, options);
        return listProject(run, ctx.cwd, customFolder(ctx));
    }

    const others = () => here.sessions().filter(({ current }) => !current);

    // Never opened twice: two processes would write the same conversation.
    async function goTo(ctx: ExtensionContext, other: LiveSession) {
        const args = jumpArguments(tmuxOf(process.env), other.tmux);
        const jumped = args && (await pi.exec("tmux", args)).code === 0;
        if (!jumped) {
            ctx.ui.notify(texts().elsewhere(escapeLine(abbreviateFolder(other.folder))), "info");
        }
    }

    async function openParallel(ctx: ExtensionContext) {
        const folder = await projectOf(pi.exec.bind(pi), ctx.cwd);
        const tmux = tmuxOf(process.env);
        const script = process.argv[1];
        if (!tmux || !script) {
            ctx.ui.notify(texts().openOne(escapeLine(abbreviateFolder(folder))), "info");
            return;
        }
        const { code, stderr } = await pi.exec("tmux", windowArguments(tmux, folder, [process.execPath, script], process.env));
        if (code !== 0) {
            ctx.ui.notify(texts().noWindow(escapeLine(stderr.trim())), "error");
        }
    }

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
        const live = here.sessions();
        const currentTui = getTui(ctx);
        // Outside the panel's border the conversation is seen.
        makeTransparent(currentTui);
        return ctx.ui.custom<Selection | undefined>(
            (tui, theme, _keys, terminate) => {
                const editor = findContainer(tui)?.children.find(isEditor);
                return new View({
                    sessions: summarize(savedOnes, current, now, live.filter((other) => !other.current)),
                    now,
                    open: new Map(live.map(({ id, state }) => [id, state])),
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
                    // During a help lesson, null goes to its left.
                    offsetX: scrollX(VIEW_WIDTH, currentTui.terminal.columns),
                },
            },
        );
    }

    function rename(ctx: ExtensionContext, session: Session, name: string) {
        if (!session.current && others().some(({ id }) => id === session.id)) {
            ctx.ui.notify(texts().renameThere, "warning");
            return false;
        }
        try {
            if (session.current) {
                pi.setSessionName(name);
            } else {
                // Like /resume.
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
        } else if (selectionMade.kind === "parallel") {
            void openParallel(ctx);
        } else if (selectionMade.kind === "new" || !selectionMade.session.current) {
            const other = selectionMade.kind === "session" && others().find(({ id }) => id === selectionMade.session.id);
            if (other) {
                void goTo(ctx, other);
                return;
            }
            // Pi only allows switching sessions from a command.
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
        const other = others().find((candidate) => candidate.id === id);
        if (other) {
            await goTo(ctx, other);
            return;
        }
        const target = id === NEW ? undefined : (await listItems(ctx)).find((candidate) => candidate.id === id);
        if (id !== NEW && !target) {
            ctx.ui.notify(t.noSession(escapeLine(id)), "warning");
            return;
        }
        if (target?.gone) {
            await bringBack(ctx, target, target.gone.home);
            return;
        }
        await (target ? ctx.switchSession(target.path) : ctx.newSession());
    }

    // The folder of that conversation no longer exists: a copy of it goes on in `home`.
    async function bringBack(ctx: ExtensionCommandContext, target: Saved, home: string) {
        const copy = SessionManager.forkFrom(target.path, home, customFolder(ctx));
        const name = target.branch ?? "";
        await ctx.switchSession(copy.getSessionFile()!, {
            // Said in the conversation: its paths are those of the deleted folder.
            withSession: async (next) => {
                await next.sendMessage({
                    customType: MOVED,
                    content:
                        `The worktree ${name} of this conversation was deleted. It is now in ${home}: use the ` +
                        "paths of this folder, not of the previous one.",
                    display: true,
                    details: { name, folder: home },
                });
            },
        });
    }

    const drawMoved: MessageRenderer<{ name: string; folder: string }> = ({ details }, _options, theme) => {
        const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
        if (details) {
            const said = texts().moved(escapeLine(details.name), escapeLine(abbreviateFolder(details.folder)));
            box.addChild(new Text(theme.fg("muted", said), 0, 0));
        }
        return box;
    };
    pi.registerMessageRenderer(MOVED, drawMoved);

    // Pi stops the agent on switching sessions, without warning. The panel, /new, /clear and
    // /resume all go through here.
    pi.on("session_before_switch", async ({ targetSessionFile }, ctx) => {
        // /resume does not know which ones are open.
        const other = targetSessionFile !== undefined && others().find(({ file }) => file === targetSessionFile);
        if (ctx.mode === "tui" && other) {
            await goTo(ctx, other);
            return { cancel: true };
        }
        if (ctx.mode !== "tui" || ctx.isIdle()) {
            return undefined;
        }
        // With `confirm`, the answers would always come out in English.
        const { title, detail, yes, no } = texts().changing;
        if ((await ctx.ui.select(`${title}\n\n${detail}`, [yes, no])) === yes) {
            return undefined;
        }
        // /new and /resume already removed the working indicator.
        ctx.ui.setWorkingVisible(true);
        return { cancel: true };
    });

    pi.events.on(SHOW_SESSIONS_EVENT, () => {
        // A click can also ask for it during a question.
        if (context && noQuestions(getTui(context))()) {
            void open(context);
        }
    });
    // A click on a row of the SESSIONS panel.
    pi.events.on(JUMP_EVENT, (data) => {
        if (!context) {
            return;
        }
        const { pid } = data as JumpNotice;
        const target = here.sessions().find((candidate) => candidate.pid === pid);
        if (target?.current) {
            context.ui.notify(texts().alreadyThere, "info");
        } else if (target) {
            void goTo(context, target);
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
            // In the menus the keys are theirs.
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
