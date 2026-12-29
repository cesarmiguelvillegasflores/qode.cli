import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { EDIT_EVENT } from "../../shared/files.ts";
import type { EditNotice } from "../../shared/files.ts";
import type { Run } from "../../shared/git.ts";
import { completedCount } from "../../shared/tasks.ts";
import { escapeLine } from "../../shared/text.ts";
import { WORK_MESSAGE } from "../../shared/work.ts";
import type { WorkDetails } from "../../shared/work.ts";
import { sameFolderIn } from "../../shared/worktrees.ts";
import { FOLDER, isDone } from "./documents.ts";
import { afterCheck, finishWork, isFinishingHere } from "./finish.ts";
import { listBranches } from "./integrate.ts";
import { productionBranch, releaseWork } from "./release.ts";
import type { Work } from "./documents.ts";
import type { Outcome } from "./verify.ts";
import { copySession, sessionIn, switchTo } from "./sessions.ts";
import type { Then } from "./sessions.ts";
import type { Move } from "./tools.ts";
import { branchOf, listAllWorks, readRepository, rootOf } from "./worktree.ts";
import { texts } from "./texts.ts";

export const COMMAND = "qode:work";
// What the command receives to move the conversation to the worktree just created.
export const MOVE = "move";
// And, followed by the name of a work just done, to offer what is left to do with its branch.
export const FINISH = "finish ";
// What was asked in the conversation. With ":", which no task name can have.
export const INTEGRATE = "integrate: ";
export const RELEASE = "release:";
// The agent said how the check of an integration went.
export const CHECKED = "checked:";

// What is kept with the message to draw it.
export interface MessageDetails extends WorkDetails {
    title: string;
    // Where the conversation moved to.
    folder?: string;
    branch?: string;
}

// The message with which the model goes on. It is in English.
function message(details: MessageDetails, path: string) {
    const where = details.folder
        ? `The conversation is now in ${details.folder}, on the branch ${details.branch}: use the paths of this folder, not of the previous one. `
        : "";
    return {
        customType: WORK_MESSAGE,
        content:
            `${where}Continue the work of the task document ${path}: read it and go on with the next unfinished task, ` +
            "keeping it with qode_update_work.",
        display: true,
        details,
    };
}

const reasonOf = (error: unknown) => escapeLine(error instanceof Error ? error.message : String(error));

// /qode:work: the task documents of every working copy, to open them or continue them.
export function workCommand(
    pi: ExtensionAPI,
    run: Run,
    pending: () => Move | undefined,
    again: (name: string) => void,
    checked: () => Outcome | undefined,
) {
    async function list(ctx: ExtensionCommandContext) {
        return listAllWorks(await readRepository(run, ctx.cwd), await rootOf(run, ctx.cwd));
    }

    async function move(ctx: ExtensionCommandContext) {
        const target = pending();
        if (!target) {
            return;
        }
        const details: MessageDetails = { ...target.details, title: target.title, folder: target.folder, branch: target.branch };
        const path = `${FOLDER}/${details.name}.md`;
        const session = copySession(ctx, target.folder, target.title);
        await switchTo(ctx, session, (next) => next.sendMessage(message(details, path), { triggerTurn: true }));
    }

    async function resume(ctx: ExtensionCommandContext, work: Work) {
        const details: MessageDetails = { name: work.name, title: work.title, tasks: work.tasks };
        const repository = await readRepository(run, ctx.cwd);
        const root = repository?.root ?? (await rootOf(run, ctx.cwd));
        if (work.root === root) {
            pi.sendMessage(message(details, work.path), { triggerTurn: true });
            return;
        }
        const folder = sameFolderIn(root, ctx.cwd, work.root);
        const moved = { ...details, folder, branch: repository?.copies.find((c) => c.path === work.root)?.branch ?? branchOf(work.name) };
        const then: Then = (next) => next.sendMessage(message(moved, work.path), { triggerTurn: true });
        await switchTo(ctx, await sessionIn(ctx, folder), then);
    }

    // "integrate: <branch or -> <name>…". One after another while the conversation stays.
    async function integrate(args: string, ctx: ExtensionCommandContext) {
        const [into, ...names] = args.split(" ").filter(Boolean);
        for (const [index, name] of names.entries()) {
            const goesOn = await finishWork(
                { pi, run, ctx, again, into: into === "-" ? undefined : into, rest: names.slice(index + 1) },
                name,
            );
            if (!goesOn) {
                return;
            }
        }
    }

    // The branch that takes what is tried on dev, if the project has both.
    async function production(ctx: ExtensionCommandContext) {
        const repository = await readRepository(run, ctx.cwd);
        return repository && productionBranch(await listBranches(run, repository.root));
    }

    async function choose(ctx: ExtensionCommandContext, works: Work[], main: string | undefined) {
        const t = texts().work;
        const current = await rootOf(run, ctx.cwd);
        const copies = (await readRepository(run, ctx.cwd))?.copies ?? [];
        const branches = new Map(copies.map((c) => [c.path, c.branch]));
        const labels = works.map((work) => {
            const counter = isDone(work) ? t.finished : texts().counter(completedCount(work.tasks), work.tasks.length);
            const where = work.root === current ? t.here : (branches.get(work.root) ?? work.root);
            return escapeLine(`${work.title || work.name} · ${counter} · ${where}`);
        });
        const release = main === undefined ? undefined : texts().release.option(escapeLine(main));
        const picked = await ctx.ui.select(t.title, [...labels, ...(release ? [release] : [])]);
        if (picked !== undefined && picked === release) {
            await releaseWork({ pi, run, ctx });
            return;
        }
        const work = picked === undefined ? undefined : works[labels.indexOf(picked)];
        if (!work) {
            return;
        }
        const canIntegrate = isDone(work) && copies.some((c) => c.branch === branchOf(work.name));
        const action = await ctx.ui.select(escapeLine(work.title || work.name), [
            ...(canIntegrate ? [t.integrate] : []),
            t.resume,
            t.open,
        ]);
        if (action === t.integrate) {
            await finishWork({ pi, run, ctx, again }, work.name);
        } else if (action === t.resume) {
            await resume(ctx, work);
        } else if (action === t.open) {
            pi.events.emit(EDIT_EVENT, { path: work.path } satisfies EditNotice);
        }
    }

    async function handle(args: string, ctx: ExtensionCommandContext) {
        const t = texts().work;
        if (ctx.mode !== "tui") {
            ctx.ui.notify(t.interactiveOnly, "warning");
            return;
        }
        if (!ctx.isIdle()) {
            ctx.ui.notify(t.busy, "warning");
            return;
        }
        const name = args.trim();
        try {
            if (name === MOVE) {
                await move(ctx);
                return;
            }
            if (name.startsWith(FINISH)) {
                const done = name.slice(FINISH.length);
                // Asked by qode itself: only where the branch is.
                if (await isFinishingHere(run, ctx.cwd, done)) {
                    await finishWork({ pi, run, ctx, again }, done);
                }
                return;
            }
            if (name.startsWith(INTEGRATE)) {
                await integrate(name.slice(INTEGRATE.length), ctx);
                return;
            }
            if (name === CHECKED) {
                const outcome = checked();
                if (outcome && (await afterCheck({ pi, run, ctx }, outcome)) && outcome.check.rest.length > 0) {
                    await integrate(`${outcome.check.into ?? "-"} ${outcome.check.rest.join(" ")}`, ctx);
                }
                return;
            }
            if (name === RELEASE) {
                await releaseWork({ pi, run, ctx });
                return;
            }
            const works = await list(ctx);
            const named = works.find((work) => work.name === name);
            if (named) {
                await resume(ctx, named);
            } else if (name) {
                ctx.ui.notify(t.unknown(escapeLine(name)), "error");
            } else {
                const main = await production(ctx);
                if (works.length === 0 && main === undefined) {
                    ctx.ui.notify(t.none, "info");
                } else {
                    await choose(ctx, works, main);
                }
            }
        } catch (error) {
            ctx.ui.notify(t.failure(reasonOf(error)), "error");
        }
    }

    return () => pi.registerCommand(COMMAND, { description: texts().work.description, handler: handle });
}
