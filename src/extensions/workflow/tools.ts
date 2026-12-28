import { defineTool } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { Run } from "../../shared/git.ts";
import type { Language } from "../../shared/language.ts";
import { TASK_STATUSES, completedCount, describe } from "../../shared/tasks.ts";
import type { TaskStatus } from "../../shared/tasks.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { ensureIdentity } from "../../shared/repository.ts";
import { repositoryTexts } from "../../shared/offerRepository.ts";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import { START_WORK_TOOL, UPDATE_WORK_TOOL } from "../../shared/work.ts";
import type { WorkDetails } from "../../shared/work.ts";
import { editedByAi } from "../../shared/edits.ts";
import { othersIn } from "../../shared/live.ts";
import { sameFolderIn } from "../../shared/worktrees.ts";
import { suggestDev } from "./dev.ts";
import type { DevChoices } from "./dev.ts";
import { changeDocument, newDocument, readDocument } from "./document.ts";
import type { WorkDocument } from "./document.ts";
import { outOfTurn } from "./gate.ts";
import { riskyPaths, verdictSinceEdits } from "./risk.ts";
import { startReview } from "../../shared/review.ts";
import { FOLDER, documentPath, readText, writeText } from "./documents.ts";
import { commitAll, listFiles, uncommitted } from "./integrate.ts";
import { branchOf, createWorktree, readRepository, rootOf, taken, worktreePath } from "./worktree.ts";
import { texts } from "./texts.ts";

// What the model reads is in English and is not translated.

// The plan the user approved and has no document yet.
export interface ApprovedPlan {
    text: string;
    steps: string[];
}

export interface Move {
    // The folder the conversation goes to.
    folder: string;
    branch: string;
    title: string;
    details: WorkDetails;
}

export interface WorkToolOptions {
    // The user is about to be asked something.
    asks?: () => void;
    run: Run;
    documentLanguage: () => Language;
    today: () => string;
    approved?: () => ApprovedPlan | undefined;
    // The name of the work of this session.
    current: () => string | undefined;
    // The session works on this one now, with these tasks.
    adopt: (details: WorkDetails) => void;
    // The conversation has to move there when the turn ends.
    move: (move: Move) => void;
    // Whether there are subagents to verify with.
    canVerify: () => boolean;
    // To suggest a development branch.
    dev?: DevChoices;
}

// A work of high risk is not closed until a verifier has approved it, unless the user says so.
// Returns whether it is closed without that.
async function guardClosing(
    before: WorkDocument,
    after: WorkDocument,
    options: WorkToolOptions,
    ctx: ExtensionContext,
    signal: AbortSignal | undefined,
) {
    const isDone = ({ tasks }: WorkDocument) => tasks.every((task) => task.status === "completed");
    if (isDone(before) || !isDone(after) || !options.canVerify()) {
        return false;
    }
    const entries = ctx.sessionManager.getBranch();
    const risky = riskyPaths(editedByAi(entries, ctx.cwd), ctx.cwd);
    const verdict = verdictSinceEdits(entries);
    if ((!after.highRisk && risky.length === 0) || verdict === "verified") {
        return false;
    }
    const t = texts().verify;
    const why = risky.length > 0 ? risky.slice(0, 3).map((r) => `${t[r.kind]}: ${escapeLine(r.path)}`) : [t.declared];
    options.asks?.();
    const answer = await ctx.ui.select(`${t[verdict ?? "question"](escapeLine(after.title))}\n\n${why.join("\n")}`, [t.first, t.without], {
        blockedKind: "question",
        ...(signal && { signal }),
    });
    if (answer !== t.without) {
        throw new Error(
            "This work is high risk and no verifier has approved it since its last change, so its last task stays " +
                `open. Send one with ${SUBAGENT_TOOL} (agent verifier) with the requirements and what changed, fix ` +
                "what it finds and verify again until it says `VERDICT: verified`, and then mark the task.",
        );
    }
    return true;
}

const reply = (text: string, details?: WorkDetails) => ({
    content: [{ type: "text" as const, text }],
    details,
});

const COMMITS = {
    each: "Commit after finishing each task, without asking.",
    asked: "Commit only when the user asks.",
};

export function startWorkTool(options: WorkToolOptions) {
    return defineTool<ReturnType<typeof startParameters>, WorkDetails | undefined>({
        name: START_WORK_TOOL,
        label: "Start work",
        description:
            "Open a large task: asks the user whether to create a branch and worktree for it or to work here, " +
            `and writes its task document, ${FOLDER}/<name>.md, which survives the conversation.`,
        promptSnippet: "Open a large task with its task document, branch and worktree",
        promptGuidelines: [
            `Use ${START_WORK_TOOL} once for every large task the user authorized, before changing any file. A ` +
                "new feature, such as user management or a cart, is a large task even if you could write it " +
                "in one go",
        ],
        parameters: startParameters(),
        defaultActive: false,
        executionMode: "sequential",
        async execute(_id, params, signal, _update, ctx) {
            if (!ctx.hasUI) {
                throw new Error("Starting a work needs the user: there is no interface.");
            }
            const { name, title, objective, requirements, tasks } = params;
            const found = await readRepository(options.run, ctx.cwd);
            const root = found?.root ?? (await rootOf(options.run, ctx.cwd));
            if (readText(root, name) !== undefined) {
                throw new Error(`${FOLDER}/${name}.md already exists: the user can resume it with /qode:work, or choose another name.`);
            }
            const ask = (text: string, choices: string[]) =>
                ctx.ui.select(text, choices, { blockedKind: "question", ...(signal && { signal }) });
            const stop = () => ({ ...reply("The user did not start the work. Stop and wait for them."), terminate: true });
            const asksDev = (question: string, choices: string[]) => {
                options.asks?.();
                return ask(question, choices);
            };
            const dev = found && options.dev ? await suggestDev(options.run, found, asksDev, options.dev) : "kept";
            if (dev === "cancelled") {
                return stop();
            }
            // Another branch now, to start from.
            const repository = dev === "moved" ? await readRepository(options.run, ctx.cwd) : found;
            const t = texts().start;
            // Why a branch cannot be offered. Without a saved session the conversation cannot move there.
            const noBranch = !repository
                ? t.noGit
                : !repository.hasCommits
                  ? t.noCommits
                  : ctx.sessionManager.getSessionFile()
                    ? undefined
                    : t.unsaved;
            const canBranch = repository !== undefined && noBranch === undefined;
            // The model only says which comes first: the choice is always the user's.
            const hereFirst = params.worktree === false;
            if (canBranch) {
                const reason = await taken(options.run, repository, name);
                if (reason) {
                    throw new Error(reason);
                }
            }

            const here = repository?.branch ? t.hereOn(escapeLine(repository.branch)) : t.here;
            const elsewhere = canBranch ? t.branch(branchOf(name)) : undefined;
            const question = [
                t.question(escapeLine(title)),
                ...(dev === "failed" ? [texts().dev.failed] : []),
                ...(noBranch ? [noBranch] : hereFirst ? [t.suggestHere] : []),
                ...(canBranch ? [t.folder(escapeLine(worktreePath(repository, name)))] : []),
            ].join("\n\n");
            options.asks?.();
            const places = !elsewhere ? [here] : hereFirst ? [here, elsewhere] : [elsewhere, here];
            const answer = await ask(question, [...places, t.cancel]);
            if (!answer || answer === t.cancel) {
                // Includes Esc. The agent stops and the user says what they want.
                return stop();
            }
            const branched = answer === elsewhere;

            // A new worktree does not get what is not committed: the user says what to do with it.
            const pending = branched ? await uncommitted(options.run, root) : [];
            let commitFirst = false;
            if (pending.length > 0) {
                const shared = othersIn(root).length > 0 ? `\n\n${t.shared}` : "";
                const handled = await ask(`${t.pending(pending.length)}\n${listFiles(pending)}${shared}`, [t.commitFirst, t.without, t.cancel]);
                if (!handled || handled === t.cancel) {
                    return stop();
                }
                commitFirst = handled === t.commitFirst;
            }

            const commits = repository ? await ask(t.commits, [t.eachTask, t.whenAsked]) : t.whenAsked;
            if (!commits) {
                return stop();
            }
            // Once everything is answered, so that cancelling leaves no commit behind.
            if (commitFirst) {
                const identity = repositoryTexts().identity;
                const known = await ensureIdentity(options.run, root, (what) => ctx.ui.input(identity[what], ""));
                if (!known || !(await commitAll(options.run, root, t.commitMessage(title)))) {
                    ctx.ui.notify(t.commitFailed, "error");
                    return {
                        ...reply("git could not commit the pending changes, so no worktree was created. Stop and wait for the user."),
                        terminate: true,
                    };
                }
            }

            const folder = branched ? await createWorktree(options.run, repository!, name) : root;
            // From here on, what changes is to be reviewed, committed or not.
            if (repository) {
                await startReview(options.run, folder, branched);
            }
            const eachTask = commits === t.eachTask;
            const branch = branched ? branchOf(name) : repository?.branch;
            const language = options.documentLanguage();
            // What the user approved is what gets done: its steps are the tasks.
            const plan = options.approved?.();
            const base = branched ? repository!.branch : undefined;
            const work = { title, objective, branch, base, eachTask, requirements, tasks: plan?.steps ?? tasks, plan: plan?.text };
            const text = newDocument(work, language, options.today());
            const path = writeText(folder, name, text, { isNew: true });
            const details: WorkDetails = { name, tasks: readDocument(text).tasks };
            options.adopt(details);

            const note =
                `Task document: ${path}. ${eachTask ? COMMITS.each : COMMITS.asked}` +
                (dev === "moved" ? " The user moved to the branch dev: read again what differs from what you saw." : "") +
                (commitFirst ? " The user had the pending changes committed first: they are in the new branch." : "") +
                (pending.length > 0 && !commitFirst
                    ? ` The user left ${pending.length} uncommitted files in ${root}, out of the new branch: do not ` +
                      "copy them or bring them yourself."
                    : "") +
                (plan ? " It holds the approved plan, and its tasks are the plan's steps." : "");
            if (branched) {
                options.move({ folder: sameFolderIn(root, ctx.cwd, folder), branch: branchOf(name), title, details });
                return {
                    ...reply(
                        `${note}\n${hereFirst ? "The user chose a new branch: work on it. " : ""}` +
                            `Created the worktree ${folder} on the branch ${branchOf(name)}. The conversation ` +
                            "moves there when this turn ends: stop now.",
                        details,
                    ),
                    terminate: true,
                };
            }
            return reply(`${note}\nMark the first task in_progress with ${UPDATE_WORK_TOOL} before changing anything.`, details);
        },
        renderCall: () => new Container(),
        renderResult: (result, _options, theme) => drawResult(result, theme),
    });
}

export function updateWorkTool(options: WorkToolOptions) {
    return defineTool<ReturnType<typeof updateParameters>, WorkDetails>({
        name: UPDATE_WORK_TOOL,
        label: "Update work",
        description:
            `Update the task document of the current large task, ${FOLDER}/<name>.md: task statuses with their ` +
            "evidence, new requirements and tasks, risk and log. Call it with no changes to read the tasks.",
        promptSnippet: "Keep the task document of a large task",
        promptGuidelines: [
            `While a task document is current, use ${UPDATE_WORK_TOOL} and not update_todos: mark a task ` +
                "in_progress when you start it and completed, with its evidence, when it is really done, one at " +
                "a time and never all at the end. Add the user's new requirements word for word",
        ],
        parameters: updateParameters(),
        defaultActive: false,
        executionMode: "sequential",
        async execute(_id, { name: named, ...changes }, signal, _update, ctx: ExtensionContext) {
            const name = named ?? options.current();
            if (!name) {
                throw new Error(`No current work: open one with ${START_WORK_TOOL}, or give its name.`);
            }
            const root = await rootOf(options.run, ctx.cwd);
            const before = readText(root, name);
            if (before === undefined) {
                throw new Error(`There is no ${FOLDER}/${name}.md in ${root}. The user can resume a work with /qode:work.`);
            }
            const isChange = Object.values(changes).some((value) => value !== undefined);
            let after = isChange ? changeDocument(before, changes, options.today()) : before;
            const early = outOfTurn(readDocument(before).tasks, readDocument(after).tasks);
            if (early) {
                throw new Error(early);
            }
            if (await guardClosing(readDocument(before), readDocument(after), options, ctx, signal)) {
                after = changeDocument(after, { unverified: true }, options.today());
            }
            if (after !== before) {
                writeText(root, name, after);
            }
            const details: WorkDetails = { name, tasks: readDocument(after).tasks };
            options.adopt(details);
            return { content: [{ type: "text", text: `${documentPath(root, name)}\n${describe(details.tasks)}` }], details };
        },
        renderCall: () => new Container(),
        renderResult: (result, _options, theme) => drawResult(result, theme),
    });
}

function drawResult(result: { content: { type: string; text?: string }[]; details?: WorkDetails | undefined }, theme: Theme) {
    const { details } = result;
    if (!details?.tasks) {
        // It was not started, or failed: what the model reads.
        const text = result.content.map((part) => part.text ?? "").join("\n");
        return new Text(theme.fg("muted", escapeText(text)), 0, 0);
    }
    const t = texts();
    return new Text(
        theme.fg("toolTitle", theme.bold(t.document)) +
            theme.fg("muted", ` · ${FOLDER}/${escapeLine(details.name)}.md · `) +
            theme.fg("text", t.counter(completedCount(details.tasks), details.tasks.length)),
        0,
        0,
    );
}

function startParameters() {
    return Type.Object({
        name: Type.String({ description: "Short name for the file and the branch: lowercase words with dashes" }),
        title: Type.String({ description: "Title of the task, in the user's language" }),
        objective: Type.String({ description: "What it achieves, in one line" }),
        requirements: Type.Array(Type.String(), {
            minItems: 1,
            description:
                "What the user asked for or chose in an answer, and how it is accepted, one per item. Quote their " +
                "exact words, strings and commands. Ask about anything open instead of assuming it",
        }),
        tasks: Type.Array(Type.String(), { minItems: 1, description: "The steps in order, short titles" }),
        worktree: Type.Optional(
            Type.Boolean({
                description:
                    "false to suggest working here first, when the project's instructions say to work on the " +
                    "current branch. The user is still offered a new branch",
            }),
        ),
    });
}

function updateParameters() {
    return Type.Object({
        name: Type.Optional(Type.String({ description: "Only to change another work than the current one" })),
        updates: Type.Optional(
            Type.Array(
                Type.Object({
                    step: Type.Integer({ minimum: 1, description: "Number of the task, from 1" }),
                    status: Type.Unsafe<TaskStatus>({ type: "string", enum: [...TASK_STATUSES] }),
                    evidence: Type.Optional(
                        Type.String({ description: "What you ran and what happened; needed to complete a task" }),
                    ),
                    note: Type.Optional(Type.String({ description: "A few words the user should know. Rarely needed" })),
                }),
            ),
        ),
        requirements: Type.Optional(
            Type.Array(Type.String(), { description: "New requirements, in the user's exact words" }),
        ),
        add: Type.Optional(Type.Array(Type.String(), { description: "Titles of new tasks" })),
        risk: Type.Optional(Type.String({ description: "The risk of the work: none, or what it touches and why" })),
        highRisk: Type.Optional(
            Type.Boolean({
                description:
                    "true if a mistake would be hard to notice or undo, or reaches beyond the change (data, " +
                    "security, contracts others use, concurrency, delivery, or no test would catch it)",
            }),
        ),
        log: Type.Optional(Type.String({ description: "A decision, finding or blocker worth keeping" })),
    });
}
