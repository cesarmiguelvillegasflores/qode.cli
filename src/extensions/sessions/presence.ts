import { realpathSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { REPOSITORY_EVENT, readBranch } from "../../shared/git.ts";
import { LIVE_EVENT, liveFolder, readLive, removeLive, saveLive } from "../../shared/live.ts";
import type { LiveNotice, LiveSession, LiveState } from "../../shared/live.ts";
import { projectOf } from "../../shared/profiles.ts";
import { firstMessageOf, sessionTitle } from "../../shared/session.ts";
import { topOf } from "../../shared/worktrees.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { tmuxOf } from "./tmux.ts";

// This qode, told to the others open, and the others, told to this one.

// How often the others are read.
const EVERY = 2000;
// The branch, which changes less, one of every so many times.
const BRANCH_EVERY = 5;

// What the session is doing, from pi's events and from the questions open.
export class Doing {
    isRunning = false;
    hasFailed = false;
    questions = 0;

    get state(): LiveState {
        if (this.questions > 0 || this.hasFailed) {
            return "waiting";
        }
        return this.isRunning ? "working" : "idle";
    }
}

type Ui = ExtensionContext["ui"];

// Every question of qode's says it blocks the agent, with `blockedKind` or `blocked`: what the
// user opened on their own does not, and they are looking at it.
export function watchQuestions(ui: Ui, doing: Doing, changed: () => void) {
    const watch = <T>(blocks: unknown, ask: () => Promise<T>) => {
        if (!blocks) {
            return ask();
        }
        doing.questions++;
        changed();
        return ask().finally(() => {
            doing.questions--;
            changed();
        });
    };
    const undo = [
        wrapMethod(ui, "select", (next) => (title, options, opts) => watch(opts?.blockedKind, () => next(title, options, opts))),
        wrapMethod(ui, "confirm", (next) => (title, message, opts) => watch(opts?.blockedKind, () => next(title, message, opts))),
        wrapMethod(ui, "input", (next) => (title, holder, opts) => watch(opts?.blockedKind, () => next(title, holder, opts))),
        wrapMethod(ui, "custom", (next) => ((factory, options) => watch(options?.blocked, () => next(factory, options))) as Ui["custom"]),
    ];
    return () => undo.forEach((remove) => remove());
}

export function presence(pi: ExtensionAPI) {
    let doing = new Doing();
    let publish = () => {};
    let stop = () => {};
    let seenNow: LiveNotice["sessions"] = [];

    function start(ctx: ExtensionContext) {
        const folder = liveFolder();
        const startedAt = Date.now() - Math.round(process.uptime() * 1000);
        const tmux = tmuxOf(process.env);
        const run = pi.exec.bind(pi);
        let place: { root: string; project: string } | undefined;
        let branch: string | undefined;
        let firstMessage: string | undefined;
        let written = "";
        let announced = "";
        let ticks = 0;
        let isStopped = false;

        publish = () => {
            if (!place || isStopped) {
                return;
            }
            firstMessage ??= firstMessageOf(ctx.sessionManager.getEntries());
            const file = ctx.sessionManager.getSessionFile();
            const own: LiveSession = {
                pid: process.pid,
                id: ctx.sessionManager.getSessionId(),
                ...(file && { file }),
                folder: ctx.cwd,
                ...place,
                ...(branch && { branch }),
                title: sessionTitle(pi.getSessionName(), firstMessage ?? ""),
                state: doing.state,
                startedAt,
                ...(tmux && { tmux }),
            };
            const record = JSON.stringify(own);
            if (record !== written) {
                written = record;
                // Only what the others would show: without it, qode goes on.
                try {
                    saveLive(folder, own);
                } catch {}
            }
            const sessions = [...readLive(folder).filter((other) => other.pid !== own.pid && other.project === own.project), own]
                .sort((a, b) => a.startedAt - b.startedAt || a.pid - b.pid)
                .map((session) => ({ ...session, current: session.pid === own.pid }));
            seenNow = sessions;
            const seen = JSON.stringify(sessions);
            if (seen !== announced) {
                announced = seen;
                pi.events.emit(LIVE_EVENT, { sessions } satisfies LiveNotice);
            }
        };
        const readGit = async () => {
            branch = await readBranch(run, ctx.cwd);
            publish();
        };
        // Without waiting: pi waits for the start of the session before showing it.
        void (async () => {
            const [top, project] = await Promise.all([topOf(run, ctx.cwd), projectOf(run, ctx.cwd)]);
            place = { root: top ?? realpathSync(ctx.cwd), project };
            await readGit();
        })().catch(() => {});

        const timer = setInterval(() => {
            if (++ticks % BRANCH_EVERY === 0) {
                void readGit().catch(() => {});
            } else {
                publish();
            }
        }, EVERY);
        timer.unref();
        const unwatch = watchQuestions(ctx.ui, doing, () => publish());
        const unsubscribe = pi.events.on(REPOSITORY_EVENT, () => void readGit().catch(() => {}));
        return () => {
            isStopped = true;
            clearInterval(timer);
            unwatch();
            unsubscribe?.();
            removeLive(folder, process.pid);
        };
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode === "tui") {
            doing = new Doing();
            stop = start(ctx);
        }
    });
    pi.on("session_shutdown", () => {
        stop();
        stop = () => {};
        publish = () => {};
        seenNow = [];
    });
    pi.on("input", () => {
        doing.hasFailed = false;
        publish();
    });
    pi.on("agent_start", () => {
        doing.isRunning = true;
        doing.hasFailed = false;
        publish();
    });
    pi.on("agent_end", ({ messages }) => {
        const last = messages.findLast((message) => message.role === "assistant");
        doing.hasFailed = last?.role === "assistant" && last.stopReason === "error";
    });
    pi.on("agent_settled", () => {
        doing.isRunning = false;
        publish();
    });

    return {
        // The project's open sessions, as of now.
        sessions() {
            publish();
            return seenNow;
        },
    };
}
