import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { formatCost, formatDuration, formatTokens } from "./format.ts";
import { createTexts } from "./language.ts";
import { escapeLine } from "./text.ts";

export const SUBAGENT_TOOL = "qode_subagent";

export type RunStatus = "waiting" | "running" | "done" | "failed" | "stopped";

// One task given to a subagent, as the chat, the panel and the screen show it.
export interface Run {
    id: string;
    agent: string;
    number: number;
    title: string;
    status: RunStatus;
    // What it is doing: the tool and what it was called with.
    activity: string;
    // The tool it is running now.
    tool?: string | undefined;
    model?: string | undefined;
    toolCalls: number;
    tokens: number;
    cost: number;
    startedAt?: number | undefined;
    endedAt?: number | undefined;
}

export const isUnderway = ({ status }: Run) => status === "waiting" || status === "running";

// This session's runs, each time something changes, and the request to see them.
export const SUBAGENTS_EVENT = "qode:subagents";
export const SHOW_SUBAGENTS_EVENT = "qode:show-subagents";

export interface SubagentsNotice {
    runs: readonly Run[];
}

export interface ShowSubagentsNotice {
    id?: string;
}

export const subagentTexts = createTexts({
    en: {
        agents: { explorer: "Explorer" } as Record<string, string>,
        waiting: "waiting",
        running: "working",
        starting: "starting",
        done: "done",
        failed: "failed",
        stopped: "stopped",
        calls: (count: number) => `${count} ${count === 1 ? "call" : "calls"}`,
    },
    es: {
        agents: { explorer: "Explorador" },
        waiting: "en espera",
        running: "trabajando",
        starting: "empezando",
        done: "terminado",
        failed: "falló",
        stopped: "detenido",
        calls: (count) => `${count} ${count === 1 ? "llamada" : "llamadas"}`,
    },
});

export const nameOf = ({ agent, number }: Pick<Run, "agent" | "number">) =>
    `${subagentTexts().agents[agent] ?? agent} ${number}`;

const ICONS = {
    waiting: ["○", "muted"],
    running: ["◐", "accent"],
    done: ["✓", "success"],
    failed: ["✗", "error"],
    stopped: ["■", "muted"],
} as const;

export const iconOf = ({ status }: Run) => ICONS[status] ?? ICONS.failed;

/** What it is doing or how it ended. */
export function doingOf(run: Run) {
    const t = subagentTexts();
    return run.status === "running" ? escapeLine(run.activity) || t.starting : t[run.status];
}

export const callsOf = ({ toolCalls }: Run) => subagentTexts().calls(toolCalls);

/** How long it has been, its calls and what it has spent. */
export function factsOf(run: Run, now: number) {
    return [
        ...(run.startedAt === undefined ? [] : [formatDuration((run.endedAt ?? now) - run.startedAt)]),
        ...(run.toolCalls > 0 ? [callsOf(run)] : []),
        ...(run.tokens > 0 ? [`${formatTokens(run.tokens)} tokens`, formatCost(run.cost)] : []),
    ];
}

export interface GuardOptions {
    // The subagent can only read, in any mode.
    readOnly: boolean;
    // Tells the session the user sees that a permission is being asked or was answered.
    announce: (status: "question" | "answered", tool: string) => void;
}

// What `permissions` gives `subagents` (through cli.ts, as extensions do not import each
// other): the extension that applies to a subagent the permissions of the session.
export type Guard = (options: GuardOptions) => ExtensionFactory;
