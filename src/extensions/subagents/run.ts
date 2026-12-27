import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";
import type { AgentSessionEvent } from "@earendil-works/pi-coding-agent";
import type { Run } from "../../shared/subagents.ts";

// Follows one subagent from its events. It does not know how its session is created.

export interface Child {
    subscribe(listener: (event: AgentSessionEvent) => void): () => void;
    prompt(text: string): Promise<unknown>;
    abort(): Promise<unknown>;
    dispose(): void;
    getLastAssistantText(): string | undefined;
    // Its conversation so far, with the reply being written, and the file that keeps it.
    messages?(): readonly AgentMessage[];
    file?: string | undefined;
    // Its model, and how much it thinks.
    model?: string | undefined;
    thinking?: string | undefined;
}

export interface Reply {
    provider: string;
    model: string;
    usage: Usage;
}

export interface Watch {
    signal?: AbortSignal | undefined;
    now: () => number;
    onChange: () => void;
    // What each of its replies spent.
    onUsage: (reply: Reply) => void;
}

// The most of a report that reaches the main agent.
export const MAX_REPORT = 30_000;

export function newRun(agent: string, number: number, title: string, id = `${agent}-${number}`): Run {
    return { id, agent, number, title, status: "waiting", activity: "", toolCalls: 0, tokens: 0, cost: 0 };
}

function describeCall(tool: string, args: unknown) {
    const { path, pattern, command } = (args ?? {}) as Record<string, unknown>;
    const what = [command, pattern, path].find((value) => typeof value === "string") as string | undefined;
    return what ? `${tool} ${what}` : tool;
}

// Runs it to the end and returns its report. It never throws: how it went is in the run. If it
// fails without having edited anything, `backup` creates another one, with the backup model, to
// do the task again.
export async function runTask(
    create: () => Promise<Child>,
    run: Run,
    task: string,
    watch: Watch,
    backup?: () => Promise<Child>,
) {
    const stopped = () => watch.signal?.aborted === true;
    let child: Child | undefined;
    let unsubscribe = () => {};
    const abort = () => void child?.abort().catch(() => {});
    let failure: string | undefined;
    let report = "";
    const set = (changes: Partial<Run>) => {
        Object.assign(run, changes);
        watch.onChange();
    };

    // The paths of the edits underway.
    const editing = new Map<string, string>();

    async function attempt(make: () => Promise<Child>) {
        failure = undefined;
        report = "";
        child = undefined;
        unsubscribe = () => {};
        try {
            if (!stopped()) {
                set({ status: "running", startedAt: run.startedAt ?? watch.now() });
                child = await make();
                // Known before its first reply.
                set({ thinking: child.thinking, ...(child.model && { model: child.model }) });
            }
            if (child && !stopped()) {
                watch.signal?.addEventListener("abort", abort, { once: true });
                unsubscribe = child.subscribe((event) => {
                    if (event.type === "tool_execution_start") {
                        const activity = describeCall(event.toolName, event.args);
                        const path = (event.args as { path?: unknown } | undefined)?.path;
                        if ((event.toolName === "edit" || event.toolName === "write") && typeof path === "string") {
                            editing.set(event.toolCallId, path);
                        }
                        set({ activity, tool: event.toolName, toolCalls: run.toolCalls + 1 });
                    } else if (event.type === "tool_execution_end") {
                        const path = event.isError ? undefined : editing.get(event.toolCallId);
                        const edited = path === undefined ? run.edited : [...new Set([...(run.edited ?? []), path])];
                        set({ tool: undefined, edited });
                    } else if (event.type === "message_end" && event.message.role === "assistant") {
                        const { usage, provider, model, stopReason, errorMessage } = event.message as AssistantMessage;
                        // A later reply that goes well, after a retry, clears it.
                        failure = stopReason === "error" ? (errorMessage ?? "The model failed.") : undefined;
                        watch.onUsage({ provider, model, usage });
                        set({
                            model,
                            tokens: run.tokens + usage.input + usage.output + usage.cacheRead + usage.cacheWrite,
                            cost: run.cost + usage.cost.total,
                        });
                    }
                });
                await child.prompt(task);
                report = child.getLastAssistantText() ?? "";
            }
        } catch (error) {
            failure = error instanceof Error ? error.message : String(error);
        } finally {
            watch.signal?.removeEventListener("abort", abort);
            unsubscribe();
            child?.dispose();
        }
    }

    await attempt(create);
    // Not after an edit: doing the task again could apply a change twice.
    if (backup && failure !== undefined && !stopped() && !run.edited?.length) {
        await attempt(backup);
    }

    if (report.length > MAX_REPORT) {
        report = `${report.slice(0, MAX_REPORT)}\n[The report was cut here.]`;
    }
    if (stopped()) {
        report = `The user stopped it before it finished.${report && `\n\n${report}`}`;
        set({ status: "stopped", endedAt: watch.now() });
    } else if (failure !== undefined) {
        report = `It failed: ${failure}${report && `\n\n${report}`}`;
        set({ status: "failed", endedAt: watch.now() });
    } else {
        report ||= "It finished without a report.";
        set({ status: "done", endedAt: watch.now() });
    }
    return report;
}

// Runs the tasks, at most `limit` at once, keeping the order of the results.
export async function inParallel<T>(limit: number, tasks: (() => Promise<T>)[]) {
    const results = new Array<T>(tasks.length);
    let next = 0;
    async function worker() {
        while (next < tasks.length) {
            const i = next++;
            results[i] = await tasks[i]!();
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
    return results;
}
