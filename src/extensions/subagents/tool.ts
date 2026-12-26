import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext, ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { formatCost, formatDuration, formatTokens } from "../../shared/format.ts";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import type { Definition } from "./definitions.ts";
import { inParallel, newRun, runTask } from "./run.ts";
import type { Child, Reply, Run } from "./run.ts";
import { texts } from "./texts.ts";

export const MAX_TASKS = 8;
const PARALLEL = 4;

export interface SubagentToolOptions {
    definitions: Definition[];
    // The session's tools that a subagent with this definition can have.
    toolsFor: (definition: Definition) => string[];
    create: (definition: Definition, tools: string[], ui: ExtensionUIContext, ctx: ExtensionContext) => Promise<Child>;
    nextNumber: (agent: string) => number;
    onUsage: (run: Run, reply: Reply) => void;
    now: () => number;
}

interface Details {
    runs: Run[];
}

export const nameOf = (run: Run) => `${texts().agents[run.agent] ?? run.agent} ${run.number}`;

// The subagents' questions are asked in the session the user sees, one at a time and saying who
// asks. Everything else they would show is left out.
export function createRelay(ui: ExtensionUIContext) {
    let last: Promise<unknown> = Promise.resolve();
    return (who: () => string): ExtensionUIContext => ({
        ...ui,
        select: (title, options, opts) => {
            const ask = () => ui.select(`${texts().asks(who())}\n\n${title}`, options, opts);
            const answer = last.then(ask, ask);
            last = answer;
            return answer;
        },
        notify: () => {},
    });
}

export function subagentTool(options: SubagentToolOptions) {
    const names = options.definitions.map((definition) => definition.name);
    let relay: { ui: ExtensionUIContext; to: ReturnType<typeof createRelay> } | undefined;

    return defineTool<ReturnType<typeof parameters>, Details | undefined>({
        name: SUBAGENT_TOOL,
        label: "Subagents",
        description:
            "Send tasks to subagents, each with its own context, and get back their reports. They run at once, " +
            `up to ${PARALLEL}. A subagent does not see this conversation. Available: ` +
            options.definitions.map((d) => `${d.name}: ${d.description}`).join(" "),
        promptSnippet: "Delegate reading and research to subagents with their own context",
        promptGuidelines: [
            `Use ${SUBAGENT_TOOL} with explorer when understanding something needs more than one round of reading: ` +
                "give each task one concrete question with all it needs to know, send independent questions in the " +
                "same call, and do not read again what a report already answers",
        ],
        parameters: parameters(names),
        defaultActive: false,
        async execute(_id, { tasks }, signal, onUpdate, ctx) {
            if (relay?.ui !== ctx.ui) {
                relay = { ui: ctx.ui, to: createRelay(ctx.ui) };
            }
            const to = relay.to;
            const jobs = tasks.map((task) => {
                const definition = options.definitions.find((d) => d.name === task.agent);
                if (!definition) {
                    throw new Error(`There is no subagent "${task.agent}". Available: ${names.join(", ")}.`);
                }
                const tools = options.toolsFor(definition);
                if (tools.length === 0) {
                    throw new Error(`This session has none of the tools of ${definition.name}.`);
                }
                return { definition, tools, task: task.task, title: task.title };
            });
            const runs = jobs.map(({ definition, title }) =>
                newRun(definition.name, options.nextNumber(definition.name), title),
            );
            const snapshot = (): Details => ({ runs: runs.map((run) => ({ ...run })) });
            const update = () => onUpdate?.({ content: [], details: snapshot() });
            // So the time they have been running is seen to go on.
            const clock = setInterval(update, 1000);
            try {
                update();
                const reports = await inParallel(
                    PARALLEL,
                    jobs.map(({ definition, tools, task }, i) => () => {
                        const run = runs[i]!;
                        const ui = to(() => nameOf(run));
                        return runTask(() => options.create(definition, tools, ui, ctx), run, task, {
                            signal,
                            now: options.now,
                            onChange: update,
                            onUsage: (reply) => options.onUsage(run, reply),
                        });
                    }),
                );
                const text = runs
                    .map((run, i) => `## ${run.agent} ${run.number}: ${run.title}\n\n${reports[i]}`)
                    .join("\n\n");
                return { content: [{ type: "text", text }], details: snapshot() };
            } finally {
                clearInterval(clock);
            }
        },
        renderCall: () => new Container(),
        renderResult(result, { expanded }, theme) {
            const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n");
            const runs = result.details?.runs;
            if (!Array.isArray(runs)) {
                // It could not start: what the model reads.
                return new Text(theme.fg("muted", escapeText(text)), 0, 0);
            }
            const lines = runs.map((run) => drawRun(run, options.now(), theme));
            if (expanded && text) {
                lines.push("", theme.fg("muted", escapeText(text)));
            }
            return new Text(lines.join("\n"), 0, 0);
        },
    });
}

const ICONS = {
    waiting: ["○", "muted"],
    running: ["◐", "accent"],
    done: ["✓", "success"],
    failed: ["✗", "error"],
    stopped: ["■", "muted"],
} as const;

function drawRun(run: Run, now: number, theme: Theme) {
    const t = texts();
    const [icon, color] = ICONS[run.status] ?? ICONS.failed;
    const doing = run.status === "running" ? escapeLine(run.activity) || t.starting : t[run.status];
    const facts = [
        ...(run.startedAt === undefined ? [] : [formatDuration((run.endedAt ?? now) - run.startedAt)]),
        ...(run.toolCalls > 0 ? [t.tools(run.toolCalls)] : []),
        ...(run.tokens > 0 ? [`${formatTokens(run.tokens)} tokens`, formatCost(run.cost)] : []),
    ];
    return (
        `${theme.fg(color, icon)} ${theme.fg("toolTitle", theme.bold(nameOf(run)))} ` +
        theme.fg("text", escapeLine(run.title)) +
        `\n  ${theme.fg("muted", [doing, ...facts].join(" · "))}`
    );
}

function parameters(names: string[]) {
    return Type.Object({
        tasks: Type.Array(
            Type.Object({
                agent: Type.Unsafe<string>({ type: "string", enum: names }),
                title: Type.String({ description: "A few words for the user, in their language" }),
                task: Type.String({
                    description:
                        "Everything the subagent needs, in English: what to find out, where to start and what to report",
                }),
            }),
            { minItems: 1, maxItems: MAX_TASKS },
        ),
    });
}
