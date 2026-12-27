import { resolve, sep } from "node:path";
import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext, ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { currentMode } from "../../shared/mode.ts";
import { SUBAGENT_TOOL, VERIFIER_AGENT, doingOf, factsOf, iconOf, nameOf, readVerdict } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import type { Definition } from "./definitions.ts";
import { inParallel, runTask } from "./run.ts";
import type { Child, Reply } from "./run.ts";
import { texts } from "./texts.ts";

export const MAX_TASKS = 8;
const PARALLEL = 4;

export interface SubagentToolOptions {
    definitions: Definition[];
    // The session's tools that a subagent with this definition can have.
    toolsFor: (definition: Definition) => string[];
    create: (
        definition: Definition,
        tools: string[],
        paths: string[] | undefined,
        ui: ExtensionUIContext,
        ctx: ExtensionContext,
        // The backup model, after its own has failed.
        model?: string,
    ) => Promise<Child>;
    // The backup model of a definition's role, if it has one that can be used.
    backup?: (definition: Definition, ctx: ExtensionContext) => Promise<string | undefined>;
    // Where the session's runs are kept (store.ts).
    runs: {
        add(agent: string, title: string, task: string, now: number): Run;
        attach(run: Run, child: Child): void;
        changed(run: Run): void;
        finish(run: Run, report: string): void;
    };
    onUsage: (run: Run, reply: Reply) => void;
    now: () => number;
}

interface Details {
    runs: Run[];
}

// The subagents' questions are asked in the session the user sees, one at a time and saying who
// asks. Everything else they, or the user's extensions in them, would show is left out.
export function createRelay(ui: ExtensionUIContext) {
    let last: Promise<unknown> = Promise.resolve();
    function queued<T>(ask: () => Promise<T>) {
        const answer = last.then(ask, ask);
        last = answer;
        return answer;
    }
    return (who: () => string): ExtensionUIContext => {
        const asking = (title: string) => `${texts().asks(who())}\n\n${title}`;
        return {
            ...ui,
            select: (title, options, opts) => queued(() => ui.select(asking(title), options, opts)),
            confirm: (title, message, opts) => queued(() => ui.confirm(asking(title), message, opts)),
            input: (title, placeholder, opts) => queued(() => ui.input(asking(title), placeholder, opts)),
            editor: (title, prefill) => queued(() => ui.editor(asking(title), prefill)),
            notify: () => {},
            onTerminalInput: () => () => {},
            setStatus: () => {},
            setWorkingMessage: () => {},
            setWorkingVisible: () => {},
            setWorkingIndicator: () => {},
            setHiddenThinkingLabel: () => {},
            setWidget: () => {},
            setFooter: () => {},
            setHeader: () => {},
            setTitle: () => {},
            custom: async <T>() => undefined as T,
            pasteToEditor: () => {},
            setEditorText: () => {},
            addAutocompleteProvider: () => {},
            setEditorComponent: () => {},
            setTheme: () => ({ success: false }),
            setToolsExpanded: () => {},
        };
    };
}

// Whether two writers could edit the same file.
function overlap(a: readonly string[], b: readonly string[], project: string) {
    const real = (path: string) => resolve(project, path);
    const inside = (folder: string, path: string) => path === folder || path.startsWith(folder + sep);
    return a.map(real).some((one) => b.map(real).some((other) => inside(one, other) || inside(other, one)));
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
            `Use ${SUBAGENT_TOOL} with writer only for a large task with parts big enough to be worth it that share ` +
                "no file: give each the paths it may edit and everything it needs, and run and check what it wrote " +
                "yourself. Never for a small change",
            `Use ${SUBAGENT_TOOL} with verifier after a high risk change, giving it the requirements and what ` +
                "changed. Fix what it finds and report what it could not check",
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
                const writes = definition.access === "write";
                if (tools.length === 0 || (writes && !tools.includes("edit") && !tools.includes("write"))) {
                    throw new Error(`This session has none of the tools of ${definition.name}.`);
                }
                const paths = writes ? (task.paths ?? []).filter((path) => path.trim() !== "") : undefined;
                if (paths?.length === 0) {
                    throw new Error(`Give ${definition.name} the paths it may edit.`);
                }
                if (writes && currentMode() === "plan") {
                    throw new Error("Plan mode changes nothing: there is nothing a writer could do.");
                }
                const message = paths ? `${task.task}\n\nYou may edit only: ${paths.join(", ")}` : task.task;
                return { definition, tools, paths, task: message, title: task.title };
            });
            const writers = jobs.flatMap(({ paths }) => (paths ? [paths] : []));
            if (writers.some((paths, i) => writers.slice(i + 1).some((other) => overlap(paths, other, ctx.cwd)))) {
                throw new Error("Two writers could edit the same file: give each its own paths, or send them one after another.");
            }
            const runs = jobs.map(({ definition, title, task }) =>
                options.runs.add(definition.name, title, task, options.now()),
            );
            const snapshot = (): Details => ({ runs: runs.map((run) => ({ ...run })) });
            const update = () => onUpdate?.({ content: [], details: snapshot() });
            // So the time they have been running is seen to go on.
            const clock = setInterval(update, 1000);
            try {
                update();
                const reports = await inParallel(
                    PARALLEL,
                    jobs.map(({ definition, tools, paths, task }, i) => async () => {
                        const run = runs[i]!;
                        const ui = to(() => nameOf(run));
                        const create = async (model?: string) => {
                            const child = await options.create(definition, tools, paths, ui, ctx, model);
                            options.runs.attach(run, child);
                            return child;
                        };
                        const backup = await options.backup?.(definition, ctx);
                        const report = await runTask(
                            () => create(),
                            run,
                            task,
                            {
                                signal,
                                now: options.now,
                                onChange: () => {
                                    options.runs.changed(run);
                                    update();
                                },
                                onUsage: (reply) => options.onUsage(run, reply),
                            },
                            backup === undefined ? undefined : () => create(backup),
                        );
                        if (run.agent === VERIFIER_AGENT && run.status === "done") {
                            run.verdict = readVerdict(report);
                        }
                        options.runs.finish(run, report);
                        return report;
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

function drawRun(run: Run, now: number, theme: Theme) {
    const [icon, color] = iconOf(run);
    return (
        `${theme.fg(color, icon)} ${theme.fg("toolTitle", theme.bold(nameOf(run)))} ` +
        theme.fg("text", escapeLine(run.title)) +
        `\n  ${theme.fg("muted", [doingOf(run), ...factsOf(run, now)].join(" · "))}`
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
                        "Everything the subagent needs, in English: what to find out or do, where to start and what to report",
                }),
                paths: Type.Optional(
                    Type.Array(Type.String(), {
                        description: "Only for writer: the files and folders of the project it may edit, relative to it",
                    }),
                ),
            }),
            { minItems: 1, maxItems: MAX_TASKS },
        ),
    });
}
