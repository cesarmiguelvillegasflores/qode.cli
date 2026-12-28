import { basename } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey, parseKey } from "@earendil-works/pi-tui";
import type { Component, OverlayOptions, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { SAVED_EVENT, SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { ShowChangesNotice } from "../../shared/files.ts";
import { CHANGES_PANEL_KEY } from "../../shared/shortcuts.ts";
import { readChanges } from "../../shared/changes.ts";
import { editedByAi } from "../../shared/edits.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { LAZYGIT_EVENT, REPOSITORY_EVENT, readBranch } from "../../shared/git.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { realModel } from "../../shared/model.ts";
import { currentMode } from "../../shared/mode.ts";
import { PROCESSES_EVENT, SHOW_PROCESSES_EVENT } from "../../shared/processes.ts";
import type { ProcessesNotice, ShowProcessesNotice, ProcessInfo } from "../../shared/processes.ts";
import { ADDONS_EVENT } from "../../shared/screens.ts";
import type { AddonsNotice } from "../../shared/screens.ts";
import { SHOW_SESSIONS_EVENT, firstMessageOf, sessionTitle } from "../../shared/session.ts";
import { agentArt } from "../../shared/null/icon.ts";
import { JUMP_EVENT, LIVE_EVENT } from "../../shared/live.ts";
import type { JumpNotice, LiveNotice } from "../../shared/live.ts";
import { SHOW_SUBAGENTS_EVENT, SUBAGENTS_EVENT, isUnderway } from "../../shared/subagents.ts";
import type { Run, ShowSubagentsNotice, SubagentsNotice } from "../../shared/subagents.ts";
import { PROFILE_EVENT } from "../../shared/profiles.ts";
import type { ProfileNotice } from "../../shared/profiles.ts";
import { TASKS_EVENT } from "../../shared/tasks.ts";
import type { TasksNotice, Task } from "../../shared/tasks.ts";
import { findContainer, focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { CHAT_EVENT, ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ChatNotice, ZonesNotice, Zone } from "../../shared/zones.ts";
import { Births } from "./births.ts";
import { WIDTH } from "./box.ts";
import { VIEW_CHANGES, changeList, collect } from "./changes.ts";
import type { SeenFile } from "./changes.ts";
import { MIN_COLUMNS, MIN_ROWS, widthBeside, drawColumn, hasRoom } from "./column.ts";
import type { Action, Column, Content } from "./column.ts";
import type { Status } from "./status.ts";
import { statusOf } from "../../shared/mcp.ts";
import type { Integration } from "./integration.ts";
import { move, isCurrent } from "./list.ts";
import { readServers } from "./mcp.ts";
import { readPlugins } from "./plugins.ts";
import { texts } from "./texts.ts";

// In case something changes from outside: the user edits, commits or touches /mcp.
const EVERY = 15_000;
// An MCP server that is connecting is checked more often.
const EVERY_CONNECTION = 1000;
// How long servers that do not say they are connecting are waited for on opening: those that
// declare their tools to the model (`direct`).
const STARTUP = 30_000;

// Between two frames of the subagents' nulls.
const FRAME = 120;

// The top bar takes the first row, and another free one separates them.
const ROW = 2;
// The free column between the conversation and the panels goes in the overlay: otherwise pi
// stretches the message backgrounds over it, only on the overlay's rows.
const MARGIN = 1;

// A column on the right, from the top bar to the bottom of the screen, with the panels: STATS
// (project, model, mode, session and integrations), the changes and, if any, the background
// processes, the subagents and the todos. Pi has no columns: everything of its own, the chat too, is drawn
// narrower and the panels are an overlay in the gap.
export function sidebar(pi: ExtensionAPI) {
    let isOpen = false;
    let tasks: readonly Task[] = [];
    let processes: readonly ProcessInfo[] = [];
    let redraw = () => {};
    let undo = () => {};
    let subagentRuns: readonly Run[] = [];
    let openSessions: LiveNotice["sessions"] = [];
    let births = new Births();
    let isShown = () => false;

    // With the keyboard in the changes list, the file it is on.
    let focusTarget: Content["focus"];

    pi.events.on(CHAT_EVENT, (data) => {
        // On the cover there are only the bar and the card. It comes out with the chat, so that
        // the chat already appears at its width.
        isOpen = (data as ChatNotice).status !== "cover";
        redraw();
    });
    let profile: ProfileNotice = { name: "none", source: "none" };
    pi.events.on(PROFILE_EVENT, (data) => {
        profile = data as ProfileNotice;
        redraw();
    });
    pi.events.on(TASKS_EVENT, (data) => {
        tasks = (data as TasksNotice).tasks;
        redraw();
    });
    pi.events.on(PROCESSES_EVENT, (data) => {
        processes = (data as ProcessesNotice).processes;
        redraw();
    });

    pi.events.on(LIVE_EVENT, (data) => {
        openSessions = (data as LiveNotice).sessions;
        redraw();
    });

    pi.events.on(SUBAGENTS_EVENT, (data) => {
        subagentRuns = (data as SubagentsNotice).runs;
        births.notice(subagentRuns, isShown());
        redraw();
    });
    pi.events.on(ZONES_EVENT, (data) => {
        const { origin, zones } = data as ZonesNotice;
        if (origin === "chat") {
            births.origin = zones.find(({ id }) => id === "null");
        }
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        redraw = () => tui.requestRender();
        const reader = readData(ctx);
        const fits = () => hasRoom(tui.terminal.columns, tui.terminal.rows);
        const isSeen = () => isOpen && fits();
        isShown = isSeen;
        const art = agentArt(tui, process.env);
        const content = (): Content => ({
            status: reader.read(),
            tasks,
            processes,
            sessions: openSessions,
            files: reader.files(),
            focus: focusTarget,
            subagents: { runs: subagentRuns, arriving: births.arriving, art, now: Date.now() },
        });

        const narrowDown = (total: number) => (isSeen() ? widthBeside(total, tui.terminal.columns) : total);
        // Everything pi draws: the conversation, what the agent does, the chat (or the question
        // in its place) and the footer. Outside `chat`'s layers, which thus already receive the
        // width left.
        const layers = tui.children.flatMap((part) => [
            wrapMethod(part, "render", (draw) => (total) => draw(narrowDown(total))),
            wrapMethod(part, "handleMouse", (handleEvent) => (event: TuiMouseEvent) => {
                const width = narrowDown(event.width);
                return event.x < width ? handleEvent({ ...event, width }) : undefined;
            }),
        ]);
        const theEditor = () => findContainer(tui)?.children.find(isEditor);
        const inChat = () => isEditor(focusedComponent(tui));

        const release = () => {
            if (focusTarget) {
                focusTarget = undefined;
                column.release(theEditor() ?? null);
            }
        };
        // The shortcut or command for the changes: it takes the keyboard, and again releases
        // it.
        toggleChanges = () => {
            if (!fits()) {
                ctx.ui.notify(texts().doesNotFit(MIN_COLUMNS, MIN_ROWS), "info");
            } else if (focusTarget) {
                release();
            } else {
                focusTarget = { option: undefined };
                column.take();
                redraw();
            }
        };
        const make = (action: Action) => {
            release();
            if (action.kind === "sessions") {
                pi.events.emit(SHOW_SESSIONS_EVENT, undefined);
            } else if (action.kind === "jump") {
                pi.events.emit(JUMP_EVENT, { pid: action.pid } satisfies JumpNotice);
            } else if (action.kind === "addons") {
                pi.events.emit(ADDONS_EVENT, { section: "mcp" } satisfies AddonsNotice);
            } else if (action.kind === "lazygit") {
                pi.events.emit(LAZYGIT_EVENT, undefined);
            } else if (action.kind === "subagents") {
                const notice: ShowSubagentsNotice = action.id === undefined ? {} : { id: action.id };
                pi.events.emit(SHOW_SUBAGENTS_EVENT, notice);
            } else if (action.kind === "processes") {
                const { kind: _type, ...notice } = action;
                pi.events.emit(SHOW_PROCESSES_EVENT, notice satisfies ShowProcessesNotice);
            } else {
                const notice: ShowChangesNotice = action.option === VIEW_CHANGES ? {} : { path: action.option };
                pi.events.emit(SHOW_CHANGES_EVENT, notice);
            }
        };
        const column = put(tui, ctx, { isSeen, content, onPress: make });

        // With the keyboard in the changes. What is not theirs returns to the chat, so that
        // typing or opening a menu does not require leaving first.
        const inList = (data: string, { option }: NonNullable<typeof focusTarget>) => {
            const list = changeList(reader.files(), ctx.ui.theme);
            const keys = getKeybindings();
            if (!isSeen()) {
                release();
                return undefined;
            }
            const chosen = isCurrent(list, option);
            const go = (steps: number) => {
                focusTarget = { option: move(list, chosen, steps) };
                redraw();
            };
            if (keys.matches(data, "tui.select.cancel")) {
                release();
            } else if (keys.matches(data, "tui.select.up")) {
                go(-1);
            } else if (keys.matches(data, "tui.select.down")) {
                go(1);
            } else if (matchesKey(data, "home")) {
                go(-Infinity);
            } else if (matchesKey(data, "end")) {
                go(Infinity);
            } else if (keys.matches(data, "tui.select.confirm")) {
                if (chosen !== undefined && !isKeyRepeat(data)) {
                    make({ kind: "change", option: chosen });
                }
            } else {
                if (parseKey(data) !== undefined || data.startsWith("\x1b[200~")) {
                    release();
                }
                return undefined;
            }
            return { consume: true };
        };
        // Pi removes this listener with the session.
        ctx.ui.onTerminalInput((data) => {
            if (isKeyRelease(data)) {
                return undefined;
            }
            // A permission question, for instance, keeps the keyboard.
            if (focusTarget && !column.focusedOne()) {
                focusTarget = undefined;
            }
            // In the menus the keys are theirs. On the cover, `chat` opens it first with any
            // key.
            if (!isOpen || (!focusTarget && !inChat())) {
                return undefined;
            }
            if (!matchesKey(data, CHANGES_PANEL_KEY)) {
                return focusTarget && inList(data, focusTarget);
            }
            if (!isKeyRepeat(data)) {
                toggleChanges();
            }
            return { consume: true };
        });
        // Their nulls move while they work.
        const animation = setInterval(() => {
            if (isSeen() && subagentRuns.some(isUnderway)) {
                redraw();
            }
        }, FRAME);
        animation.unref();
        undo = () => {
            clearInterval(animation);
            births.stop();
            births = new Births();
            subagentRuns = [];
            openSessions = [];
            isShown = () => false;
            layers.forEach((remove) => remove());
            focusTarget = undefined;
            column.remove();
            reader.stop();
        };
    });

    pi.on("session_shutdown", () => {
        undo();
        undo = () => {};
        redraw = () => {};
        toggleChanges = () => {};
    });

    let toggleChanges = () => {};
    function register() {
        pi.registerCommand("qode:changes-panel", {
            description: texts().chooseChange,
            handler: async () => toggleChanges(),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    function put(
        tui: TUI,
        ctx: ExtensionContext,
        { isSeen, content, onPress }: {
            isSeen: () => boolean;
            content: () => Content;
            onPress: (action: Action) => void;
        },
    ) {
        let column: Column = { lines: [], zones: [], buttons: [], slots: [] };
        let announcedZones = "";

        const announceZones = (zones: Zone[]) => {
            const settingKey = zonesKey(zones);
            if (settingKey !== announcedZones) {
                announcedZones = settingKey;
                pi.events.emit(ZONES_EVENT, { origin: "sidebar", zones } satisfies ZonesNotice);
            }
        };
        const options: OverlayOptions = {
            anchor: "top-right",
            width: MARGIN + WIDTH,
            margin: { top: ROW, right: 1 },
            nonCapturing: true,
            visible: () => {
                const visible = isSeen();
                if (!visible) {
                    announceZones([]);
                }
                return visible;
            },
        };
        const overlay = tui.showOverlay(
            {
                render() {
                    const { columns, rows } = tui.terminal;
                    const { theme } = ctx.ui;
                    // With a menu in front, the editor is still in the container.
                    const editor = findContainer(tui)?.children.find(isEditor);
                    column = drawColumn(
                        content(),
                        rows - ROW,
                        theme,
                        (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                    );
                    const col = columns - WIDTH - 1;
                    announceZones(
                        column.zones.map((zone) => ({ ...zone, row: zone.row + ROW, col: zone.col + col })),
                    );
                    // Past the border and its free column.
                    births.place(
                        column.slots.map(({ id, row }) => ({ id, row: row + ROW, col: col + 2 })),
                        { tui, topic: () => ctx.ui.theme, art: content().subagents!.art },
                    );
                    return column.lines.map((line) => " ".repeat(MARGIN) + line);
                },
                invalidate() {},
                // What it does not handle, like the wheel, reaches the conversation.
                handleMouse(event) {
                    const x = event.x - MARGIN;
                    const button = column.buttons.find(
                        ({ row, col, width, height }) =>
                            event.y >= row &&
                            event.y < row + height &&
                            x >= col &&
                            x < col + width,
                    );
                    if (
                        !button ||
                        event.button !== "left" ||
                        (event.type !== "press" && event.type !== "click")
                    ) {
                        return undefined;
                    }
                    if (event.type === "click") {
                        onPress(button.action);
                    }
                    return { handled: true };
                },
            },
            options,
        );
        return {
            take: () => overlay.focus(),
            release: (target: Component | null) => overlay.unfocus({ target }),
            focusedOne: () => overlay.isFocused(),
            remove: () => {
                overlay.hide();
                announceZones([]);
            },
        };
    }

    // Reads in the background what the panel shows. The model and the mode are looked at when
    // drawing: whoever changes them already redraws the screen.
    function readData(ctx: ExtensionContext) {
        const folder = abbreviateFolder(ctx.cwd);
        // The root has no name.
        const project = basename(ctx.cwd) || ctx.cwd;
        const execute = pi.exec.bind(pi);
        const started = Date.now();
        let isActive = true;
        let branch: string | undefined;
        let files: SeenFile[] | undefined;
        let withGit = false;
        let servers: string[] = [];
        let mcp: Integration[] = [];
        const pendingOnes = new Set<string>();
        // Does not change once written.
        let firstMessageText: string | undefined;
        let plugins: Integration[] = [];

        // Never twice at once: a notice arriving during a read repeats it when it ends.
        const oneByOne = (read: () => Promise<void>) => {
            let isReading = false;
            let repeat = false;
            return async function readOther(): Promise<void> {
                if (isReading) {
                    repeat = true;
                    return;
                }
                isReading = true;
                try {
                    await read();
                } catch {
                    // What was known stays.
                } finally {
                    isReading = false;
                }
                if (isActive) {
                    redraw();
                    if (repeat) {
                        repeat = false;
                        await readOther();
                    }
                }
            };
        };

        const checkGit = oneByOne(async () => {
            const [newBranch, readItems] = await Promise.all([
                readBranch(execute, ctx.cwd),
                readChanges(execute, ctx.cwd),
            ]);
            branch = newBranch;
            // If git does not answer in time, what was known stays.
            if (!readItems && withGit) {
                return;
            }
            withGit = readItems !== undefined;
            files = collect(editedByAi(ctx.sessionManager.getBranch(), ctx.cwd), readItems, ctx.cwd);
        });

        const checkConnections = () => {
            const starting = Date.now() - started < STARTUP;
            const freshItems = servers.map((name): Integration => {
                const status = statusOf(name, pi);
                if (status === "connecting") {
                    pendingOnes.add(name);
                }
                // If it was pending and no longer is, it failed.
                const wait = status === "down" && starting && !pendingOnes.has(name);
                return { name, status: wait ? "connecting" : status };
            });
            if (JSON.stringify(freshItems) !== JSON.stringify(mcp)) {
                mcp = freshItems;
                redraw();
            }
        };
        const checkIntegrations = oneByOne(async () => {
            const where = { piFolder: getAgentDir(), project: ctx.cwd, trusted: ctx.isProjectTrusted() };
            // With --no-mcp there is no /mcp, and no server connects.
            const withMcp = pi.getCommands().some(({ name }) => name === "mcp");
            servers = withMcp ? await readServers(where, pi.getMcpServers()) : [];
            if (isActive) {
                checkConnections();
                plugins = await readPlugins(where);
            }
        });

        const checkAll = () => {
            void checkGit();
            void checkIntegrations();
        };
        checkAll();
        const clocks = [
            setInterval(checkAll, EVERY),
            setInterval(() => {
                if (mcp.some(({ status }) => status === "connecting")) {
                    checkConnections();
                }
            }, EVERY_CONNECTION),
        ];
        // They must not keep qode from exiting.
        clocks.forEach((clock) => clock.unref());
        rereadGit = () => void checkGit();

        return {
            read: (): Status => {
                const model = realModel(ctx);
                const { sessionManager } = ctx;
                firstMessageText ??= firstMessageOf(sessionManager.getEntries());
                return {
                    project,
                    folder,
                    branch,
                    model: model?.id,
                    level: model?.reasoning ? pi.getThinkingLevel() : undefined,
                    profile,
                    mode: currentMode(),
                    session: sessionTitle(sessionManager.getSessionName(), firstMessageText ?? ""),
                    mcp,
                    plugins,
                };
            },
            stop: () => {
                isActive = false;
                clocks.forEach((clock) => clearInterval(clock));
                rereadGit = () => {};
            },
            files: () => files,
        };
    }

    // Moments at which the files or the branch may have changed.
    let rereadGit = () => {};
    pi.on("tool_result", () => rereadGit());
    // At the end of the turn, pi has already noted in the session what the agent edited.
    pi.on("turn_end", () => rereadGit());
    pi.on("agent_end", () => rereadGit());
    pi.events.on(SAVED_EVENT, () => rereadGit());
    pi.events.on(REPOSITORY_EVENT, () => rereadGit());
    pi.on("input", () => rereadGit());

    // On changing the session's name.
    pi.on("session_info_changed", () => redraw());
}
