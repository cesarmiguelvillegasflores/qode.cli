import { join } from "node:path";
import { createLocalBashOperations, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { PROCESSES_KEY } from "../../shared/shortcuts.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { scrollX } from "../../shared/side.ts";
import { PROCESSES_EVENT, SHOW_PROCESSES_EVENT } from "../../shared/processes.ts";
import type { ProcessesNotice, ShowProcessesNotice, ProcessInfo } from "../../shared/processes.ts";
import { BACKGROUND_TOOL } from "../../shared/shell.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, isEditor, getTui, noQuestions, canOpenScreen, overQuestion } from "../../shared/tui.ts";
import { pause, resume, terminate } from "./control.ts";
import { Delivery } from "./delivery.ts";
import { NOTICE_TYPE, notice, drawNotice, backgroundTool } from "./tool.ts";
import { readProcesses } from "./list.ts";
import { userEnvironment, mark } from "./marker.ts";
import { system } from "./platforms/index.ts";
import type { System } from "./platforms/types.ts";
import { texts } from "./texts.ts";
import { Jobs } from "./jobs.ts";
import { VIEW_WIDTH, View } from "./view.ts";
import type { Order } from "./view.ts";

const EVERY = 2000;

// Outside the function on purpose: with /new, /resume or /reload the jobs keep running.
const jobs = new Jobs();

const DO = { pause, resume, terminate };
// They go to the model, so they are not translated.
const DONE: Record<Order, string> = { pause: "paused", resume: "resumed", terminate: "ended" };

// They go to the model, so they are not translated. Without them it waits for a server that
// never ends.
export const RULE =
    "bash waits for the command to end, so run servers, watchers and anything else that keeps running in the " +
    "background, with its output in a file outside the project (npm run dev > /tmp/dev.log 2>&1 &), and read " +
    "that file to check that it started. The user sees what is running in a panel";
// The one that goes when there is bash_background.
export const JOBS_RULE =
    `bash waits for the command to end. Use ${BACKGROUND_TOOL} instead for anything that takes long ` +
    "(a test suite, a build, waiting for CI) or keeps running (a server, a watcher): it returns at once and you " +
    "get a notice when it ends, so never sleep or poll to wait for it. Read its output file to check that a " +
    "server started. The user sees what is running in a panel";

// What keeps running after its command ends, like a local server, and the commands the agent
// launches without waiting for them. The `sidebar` extension draws them, and here they are
// managed: /qode:processes, Alt+S or a click on their panel.
export function processes(pi: ExtensionAPI) {
    let stop = () => {};
    // Returns whether it could.
    let checkNow = async () => false;
    let list: readonly ProcessInfo[] = [];
    let view: View | undefined;
    let context: ExtensionContext | undefined;
    // What the user did with them since the last message.
    const doneItems = new Map<string, Order>();
    let delivery: Delivery | undefined;

    pi.registerTool(backgroundTool(pi, jobs));
    pi.registerMessageRenderer(NOTICE_TYPE, drawNotice);
    pi.on("agent_start", () => delivery?.starts());
    pi.on("agent_settled", ({ aborted }) => delivery?.settles(aborted === true));
    pi.on("message_start", ({ message }) => {
        if (message.role === "custom" && message.customType === NOTICE_TYPE) {
            const id = (message.details as { id?: unknown } | undefined)?.id;
            if (typeof id === "number") {
                delivery?.arrived(id);
            }
        }
    });

    pi.on("session_start", (_e, ctx) => {
        // Without an interface qode exits on replying, so there would be nobody to tell. And
        // without pi's bash it is not offered: no commands are run, or another extension runs
        // them its own way, as on another machine or locked in.
        const activeOnes = pi.getActiveTools();
        const bash = pi.getAllTools().find(({ name }) => name === "bash");
        if (!ctx.hasUI || !activeOnes.includes("bash") || bash?.sourceInfo.source !== "builtin") {
            pi.setActiveTools(activeOnes.filter((name) => name !== BACKGROUND_TOOL));
        }
        const ownOne = new Delivery({
            send: (end, wake) =>
                pi.sendMessage(notice(end), { triggerTurn: wake, deliverAs: "steer" }),
            idle: () => ctx.isIdle(),
        });
        delivery = ownOne;
        jobs.listen((end) => ownOne.deliver(end));
        mark(process.env, { qode: process.pid, project: ctx.cwd });
        stop();
        list = [];
        if (ctx.mode !== "tui") {
            return;
        }
        context = ctx;
        if (system) {
            ({ stop, checkNow } = watch(ctx.cwd, system, (processes) => {
                list = processes;
                pi.events.emit(PROCESSES_EVENT, { processes } satisfies ProcessesNotice);
                view?.update(processes);
            }));
        }
        const tui = getTui(ctx);
        ctx.ui.onTerminalInput((data) => {
            // In the menus the keys are theirs.
            if (!matchesKey(data, PROCESSES_KEY) || isKeyRelease(data) || !canOpenScreen(tui)) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void overQuestion(tui, () => open(ctx));
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", ({ reason }) => {
        stop();
        stop = () => {};
        context = undefined;
        delivery?.close();
        delivery = undefined;
        jobs.listen(undefined);
        if (reason === "quit") {
            jobs.close();
        } else if (reason !== "reload") {
            jobs.forget();
        }
    });

    pi.on("user_bash", () => {
        // With another shell chosen in the settings, pi runs it, as it knows how to open it.
        if (!system || pi.getSettings().shellPath) {
            return undefined;
        }
        const local = createLocalBashOperations();
        return {
            operations: {
                exec: (command, folder, options) =>
                    local.exec(command, folder, {
                        ...options,
                        env: userEnvironment(options.env ?? process.env, join(getAgentDir(), "bin")),
                    }),
            },
        };
    });

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        const { selectedTools, promptGuidelines } = systemPromptOptions;
        if (selectedTools.includes("bash")) {
            promptGuidelines.push(selectedTools.includes(BACKGROUND_TOOL) ? JOBS_RULE : RULE);
        }
        if (doneItems.size === 0) {
            return undefined;
        }
        // Otherwise, it would count on a server that no longer responds.
        const whichOnes = [...doneItems].map(([command, shellCommand]) => `- ${JSON.stringify(command)}: ${DONE[shellCommand]}`).join("\n");
        doneItems.clear();
        return {
            message: {
                customType: "qode-processes",
                content: `The user managed these background processes since your last turn. Don't start them again unless asked:\n${whichOnes}`,
                display: false,
            },
        };
    });

    async function make(shellCommand: Order, proc: ProcessInfo) {
        const t = texts();
        // Before ending it, as its end may arrive right away.
        const job = shellCommand === "terminate" ? proc.job : undefined;
        if (job !== undefined) {
            jobs.stop(job);
        }
        const ok = system !== undefined && (await DO[shellCommand](proc, system).catch(() => false));
        if (job !== undefined) {
            // Its notice already says the user ended it.
            if (!ok) {
                jobs.stop(job, false);
            }
        } else if (ok && shellCommand === "resume" && doneItems.get(proc.command) === "pause") {
            // It is as the agent left it.
            doneItems.delete(proc.command);
        } else if (ok) {
            doneItems.set(proc.command, shellCommand);
        }
        await checkNow();
        return ok ? undefined : shellCommand === "terminate" ? t.neverEnds : t.couldNot;
    }

    async function open(ctx: ExtensionContext, pid?: number) {
        if (view || ctx.mode !== "tui") {
            return;
        }
        if (list.length === 0) {
            const wasAble = await checkNow();
            if (list.length === 0) {
                ctx.ui.notify(wasAble ? texts().noOne : texts().cannotBeSeen, "info");
                return;
            }
            if (view) {
                return;
            }
        }
        const currentTui = getTui(ctx);
        // Outside the panel's border the conversation is seen.
        makeTransparent(currentTui);
        // How long they have been running.
        const clock = setInterval(() => currentTui.requestRender(), 1000).unref();
        try {
            await ctx.ui.custom<void>(
                (tui, theme, _keys, close) => {
                    const editor = findContainer(tui)?.children.find(isEditor);
                    view = new View({
                        processes: list,
                        initial: pid,
                        make,
                        theme,
                        terminalRows: () => tui.terminal.rows,
                        border: (text) => editor?.borderColor?.(text) ?? text,
                        redraw: () => tui.requestRender(),
                        close: () => close(),
                    });
                    return view;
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
        } finally {
            clearInterval(clock);
            view = undefined;
        }
    }

    pi.events.on(SHOW_PROCESSES_EVENT, (data) => {
        // A click can also ask for it during a question.
        if (context && noQuestions(getTui(context))()) {
            void open(context, (data as ShowProcessesNotice).pid);
        }
    });

    function register() {
        pi.registerCommand("qode:processes", {
            description: texts().description,
            handler: (_args, ctx) => open(ctx),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}

// Announces only when the list changes.
function watch(project: string, system: System, announce: (list: ProcessInfo[]) => void) {
    let isActive = true;
    let previous = "";
    let clock: NodeJS.Timeout | undefined;
    const read = async () => {
        try {
            const list = await readProcesses(project, system);
            const settingKey = JSON.stringify(list.map(({ pid, command, isPaused }) => [pid, command, isPaused]));
            if (isActive && settingKey !== previous) {
                previous = settingKey;
                announce(list);
            }
            return true;
        } catch {
            // What was known stays.
            return false;
        }
    };
    const lookAt = async () => {
        await read();
        if (isActive) {
            // It must not keep qode from exiting.
            clock = setTimeout(lookAt, EVERY).unref();
        }
    };
    void lookAt();
    return {
        stop: () => {
            isActive = false;
            clearTimeout(clock);
        },
        checkNow: read,
    };
}
