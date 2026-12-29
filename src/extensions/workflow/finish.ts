import { existsSync } from "node:fs";
import type { ExtensionAPI, ExtensionCommandContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";
import { ASK_EVENT } from "../../shared/ask.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { REPOSITORY_EVENT, git, processRun } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { repositoryTexts } from "../../shared/offerRepository.ts";
import { ensureIdentity } from "../../shared/repository.ts";
import { completedCount } from "../../shared/tasks.ts";
import { INTEGRATE_WORK_TOOL, REPORT_CHECK_TOOL } from "../../shared/work.ts";
import { CAUTIOUS } from "../../shared/worktrees.ts";
import { SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { ShowChangesNotice } from "../../shared/files.ts";
import { carryReview, forgetReview, pendingFiles } from "../../shared/review.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { readBase, readDocument } from "./document.ts";
import { FOLDER, isDone, readText } from "./documents.ts";
import { isShared } from "./presence.ts";
import { LONG, commitAll, defaultTarget, ignoredFiles, keepDocument, listBranches, listFiles, removeWorktree, uncommitted } from "./integrate.ts";
import { mergeAsking, report } from "./merging.ts";
import { copySession, sessionIn, switchTo } from "./sessions.ts";
import { verifyMessage } from "./verify.ts";
import type { Check, Outcome } from "./verify.ts";
import { branchOf, readRepository } from "./worktree.ts";
import { texts } from "./texts.ts";

// What a finished task of its own branch offers: to improve it, to bring it into another branch
// and to remove its worktree. qode does it, not the model.

// The message left in the conversation that moved out of a deleted worktree.
export const FINISHED_MESSAGE = "qode:finished";

export interface FinishedDetails {
    target: string;
    removed: boolean;
    // Where the conversation moved to, if it did.
    folder?: string;
    // The branch of that folder; if it did not move, the integrated one.
    branch: string;
}

export interface Finishing {
    pi: ExtensionAPI;
    run: Run;
    ctx: ExtensionCommandContext;
    // The agent goes on with this work: offer all this again when it is done.
    again: (name: string) => void;
    // The branch the user named, and the works still to integrate after this one.
    into?: string | undefined;
    rest?: readonly string[];
}

function asking(pi: ExtensionAPI, ctx: ExtensionCommandContext) {
    return (question: string, choices: string[]) => {
        pi.events.emit(ASK_EVENT, undefined);
        return ctx.ui.select(question, choices, { blockedKind: "question" });
    };
}

// Whether the branch of that work is open in the folder of the conversation.
export async function isFinishingHere(run: Run, folder: string, name: string) {
    const repository = await readRepository(run, folder);
    return repository?.copies.some(({ path, branch }) => branch === branchOf(name) && path === repository.root) === true;
}

// Returns whether another work can be offered after it: not if the conversation moved to another
// session or the agent has something to do.
export async function finishWork({ pi, run, ctx, again, into: wanted, rest = [] }: Finishing, name: string): Promise<boolean> {
    const t = texts().finish;
    const repository = await readRepository(run, ctx.cwd);
    const source = branchOf(name);
    const copy = repository?.copies.find(({ branch }) => branch === source);
    const text = copy && readText(copy.path, name);
    if (!repository || !copy || text === undefined) {
        ctx.ui.notify(t.noBranch, "info");
        return true;
    }
    const document = readDocument(text);
    const title = document.title || name;
    const branches = (await listBranches(run, copy.path)).filter((branch) => branch !== source);
    const target = wanted !== undefined && branches.includes(wanted) ? wanted : defaultTarget(branches, readBase(text), source);
    const ask = asking(pi, ctx);
    const here = repository.root === copy.path;

    // The agent works in the worktree: if the conversation is elsewhere, it goes there first.
    async function tell(request: string) {
        const message =
            rest.length === 0
                ? request
                : `${request}\nThe user also asked to integrate ${rest.join(", ")}: when this is done, call ` +
                  `${INTEGRATE_WORK_TOOL} for them.`;
        if (here) {
            again(name);
            pi.sendUserMessage(message);
        } else {
            await switchTo(ctx, await sessionIn(ctx, copy!.path), (next) => next.sendUserMessage(message));
        }
    }

    const into = target === undefined ? undefined : t.into(escapeLine(target));
    const question = isDone(document)
        ? t.question(escapeLine(title), source)
        : t.unfinished(escapeLine(title), texts().counter(completedCount(document.tasks), document.tasks.length), source);
    const answer = await ask(question, [
        t.improve,
        ...(into ? [into] : []),
        ...(branches.length > 0 ? [t.intoOther] : []),
        t.leave,
    ]);
    if (answer === t.improve) {
        const improvement = (await ctx.ui.input(t.improvePrompt, ""))?.trim();
        if (improvement) {
            await tell(improvement);
            return false;
        }
        return true;
    }
    let chosen = answer !== undefined && answer === into ? target : undefined;
    if (answer === t.intoOther) {
        const open = new Map(repository.copies.map(({ branch, path }) => [branch, path]));
        const labels = branches.map((branch) => {
            const folder = open.get(branch);
            return escapeLine(folder ? `${branch} · ${abbreviateFolder(folder)}` : branch);
        });
        const picked = await ask(t.choose, labels);
        chosen = picked === undefined ? undefined : branches[labels.indexOf(picked)];
    }
    if (chosen === undefined) {
        if (answer === t.leave) {
            ctx.ui.notify(t.later, "info");
        }
        return true;
    }
    // A task goes to dev first, to be tried there.
    if ((chosen === "main" || chosen === "master") && branches.includes("dev")) {
        if ((await ask(t.skipsDev(chosen), [t.anyway, t.cancel])) !== t.anyway) {
            return true;
        }
    }

    const changed = await uncommitted(run, copy.path);
    const busy = isShared(copy.path) ? `\n\n${t.busy}` : "";
    if (changed.length > 0 && (await ask(`${t.uncommitted}\n${listFiles(changed)}${busy}`, [t.commit, t.cancel])) !== t.commit) {
        return true;
    }
    // A commit and a merge commit need it.
    const identity = repositoryTexts().identity;
    if (!(await ensureIdentity(run, copy.path, (what) => ctx.ui.input(identity[what], "")))) {
        return true;
    }
    if (changed.length > 0 && !(await commitAll(run, copy.path, title))) {
        report(pi, t.commitFailed, `qode could not commit in ${copy.path}: ${source} was not integrated.`);
        return true;
    }
    const before = await commitOf(run, repository.main, chosen);
    const result = await mergeAsking({ pi, run, ctx, ask, repository, source, target: chosen });
    const safe = escapeLine(chosen);
    if (result === "conflict") {
        const resolve = t.resolve(source);
        if ((await ask(t.conflict(source, safe), [resolve, t.leave])) === resolve) {
            await tell(
                `Merge the branch ${chosen} into this one (${source}), resolve the conflicts keeping what both ` +
                    `sides did, run what checks it and commit. Do not change ${chosen}.`,
            );
            return false;
        }
        report(pi, t.conflict(source, safe), `${source} conflicts with ${chosen}: nothing changed, and the user left it so.`);
        return true;
    }
    if (result !== "merged") {
        return true;
    }
    pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
    ctx.ui.notify(t.merged(safe), "info");
    await carryReview(run, copy.path, chosen);

    // Where the target is open the agent checks that it all works together, before anything is
    // deleted. Not if it has no way to say how it went, or if nothing was merged.
    const folder = repository.copies.find(({ branch, path }) => branch === chosen && path !== copy.path)?.path;
    const after = await commitOf(run, repository.main, chosen);
    if (folder && before && after && before !== after && pi.getActiveTools().includes(REPORT_CHECK_TOOL)) {
        const check: Check = { name, title, source, target: chosen, folder, worktree: copy.path, before, merge: after, rest: [...rest], into: wanted };
        if (repository.root === folder) {
            pi.sendMessage(verifyMessage(check), { triggerTurn: true });
        } else {
            const session = here ? copyOrNew(ctx, folder, title) : await sessionIn(ctx, folder);
            await switchTo(ctx, await session, (next) => next.sendMessage(verifyMessage(check), { triggerTurn: true }));
        }
        return false;
    }
    return offerRemoval({ pi, run, ctx, ask }, { name, title, source, target: chosen, main: repository.main, worktree: copy.path, here });
}

// The commit a branch is at.
async function commitOf(run: Run, folder: string, branch: string) {
    return (await git(run, folder, [...CAUTIOUS, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]))?.trim();
}

// A copy of this conversation there. One without messages has no file to copy.
async function copyOrNew(ctx: ExtensionCommandContext, folder: string, title: string) {
    const file = ctx.sessionManager.getSessionFile();
    return file && existsSync(file) ? copySession(ctx, folder, title) : sessionIn(ctx, folder);
}

export interface Checked {
    pi: ExtensionAPI;
    run: Run;
    ctx: ExtensionCommandContext;
}

// What the agent found after integrating. Returns whether the works left can be integrated.
export async function afterCheck({ pi, run, ctx }: Checked, { check, passed, summary }: Outcome): Promise<boolean> {
    const t = texts().finish;
    const { name, title, source, target, folder, worktree, rest } = check;
    const safe = escapeLine(target);
    const ask = asking(pi, ctx);
    const repository = await readRepository(run, ctx.cwd);
    if (passed) {
        ctx.ui.notify(t.passed(safe), "info");
        return !repository || !repository.copies.some(({ path }) => path === worktree)
            ? true
            : offerRemoval({ pi, run, ctx, ask }, { name, title, source, target, main: repository.main, worktree, here: false });
    }
    const left = rest.length > 0 ? ` Still not integrated: ${rest.join(", ")}.` : "";
    const fix = t.fix(safe);
    const answer = await ask(`${t.checkFailed(safe)}\n\n${escapeText(summary)}`, [fix, t.undo]);
    if (answer === fix) {
        pi.sendMessage(verifyMessage(check, summary), { triggerTurn: true });
        return false;
    }
    if (answer !== t.undo) {
        report(pi, t.leftFailing(safe), `The checks of ${source} on ${target} fail and the user left it so: ${summary}${left}`);
        return false;
    }
    // Only the merge, and only while nobody else has it: never over later commits.
    const published = (await git(run, folder, [...CAUTIOUS, "branch", "-r", "--contains", check.merge]))?.trim();
    const undone =
        (await commitOf(run, folder, target)) === check.merge &&
        published === "" &&
        (await git(run, folder, [...CAUTIOUS, "reset", "--keep", check.before], LONG)) !== undefined;
    pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
    report(
        pi,
        undone ? t.undone(safe, source) : t.notUndone(safe),
        undone
            ? `The user undid the integration of ${source} into ${target} because its checks failed: ${summary} ` +
                  `The branch and its worktree, ${worktree}, stay.${left}`
            : `The integration of ${source} into ${target} could not be undone safely. Its checks fail: ${summary}${left}`,
    );
    return false;
}

interface Removal {
    name: string;
    title: string;
    source: string;
    target: string;
    main: string;
    worktree: string;
    // The conversation is in the worktree.
    here: boolean;
}

// The files of the worktree not reviewed yet; once the changes were opened, those of them that
// are not reviewed in the folder that stays either.
async function unseenFiles(run: Run, worktree: string, destination: string | undefined) {
    const paths = async (root: string) =>
        (await pendingFiles(run, root)).map(({ path }) => path).filter((path) => !path.startsWith(`${FOLDER}/`));
    const own = await paths(worktree);
    if (!destination) {
        return own.length;
    }
    const there = new Set(await paths(destination));
    return own.filter((path) => there.has(path)).length;
}

// Once integrated: delete the worktree and its branch, or keep them.
async function offerRemoval(
    { pi, run, ctx, ask }: Checked & { ask: ReturnType<typeof asking> },
    { name, title, source, target, main, worktree, here }: Removal,
): Promise<boolean> {
    const t = texts().finish;
    const safe = escapeLine(target);
    const integrated = (more: string) =>
        pi.sendMessage({
            customType: FINISHED_MESSAGE,
            content: `The branch ${source} was integrated into ${target}${more}`,
            display: true,
            details: { target: target, removed: false, branch: source } satisfies FinishedDetails,
        });
    // Deleted under its feet, it could not go on.
    if (isShared(worktree)) {
        ctx.ui.notify(t.occupied(source), "warning");
        integrated(`. Its worktree, ${worktree}, stays: another session is open in it.`);
        return true;
    }

    const ignored = await ignoredFiles(run, worktree);
    const warning = ignored.length > 0 ? `\n\n${t.ignored}\n${listFiles(ignored)}` : "";
    function openTarget(repository: Awaited<ReturnType<typeof readRepository>>) {
        return repository?.copies.find(({ branch, path }) => branch === target && path !== worktree)?.path;
    }
    // What was not seen stays listed in the target, but this is the moment to see it here: the
    // question comes back on closing the changes.
    let reviewed = false;
    let removing: string | undefined;
    for (;;) {
        const unseen = await unseenFiles(run, worktree, reviewed ? openTarget(await readRepository(run, ctx.cwd)) : undefined);
        const pending = unseen > 0 ? `\n\n${t.unreviewed(unseen, safe)}` : "";
        const remove = reviewed ? t.deleteReviewed : t.delete;
        removing = await ask(`${t.remove(source)}${pending}${warning}`, [...(unseen > 0 ? [t.reviewFirst] : []), remove, t.keep]);
        if (removing !== t.reviewFirst) {
            removing = removing === remove ? t.delete : removing;
            break;
        }
        await new Promise<void>((done) => pi.events.emit(SHOW_CHANGES_EVENT, { done } satisfies ShowChangesNotice));
        reviewed = true;
    }
    if (removing !== t.delete) {
        integrated(`. Its worktree, ${worktree}, stays.`);
        return true;
    }
    const open = (await readRepository(run, ctx.cwd))!.copies;
    const destination = openTarget(await readRepository(run, ctx.cwd)) ?? main;
    keepDocument(worktree, destination, name);
    const removal = { main: main, worktree: worktree, branch: source, into: target };
    if (!here) {
        const removed = await removeWorktree(run, removal);
        if (removed) {
            await forgetReview(run, main, source);
        }
        ctx.ui.notify(removed ? t.removed : t.notRemoved, "info");
        if (removed) {
            pi.sendMessage({
                customType: FINISHED_MESSAGE,
                content: `The branch ${source} was integrated into ${target} and its worktree, ${worktree}, deleted.`,
                display: true,
                details: { target: target, removed, branch: source } satisfies FinishedDetails,
            });
        } else {
            integrated(`, but its worktree, ${worktree}, could not be deleted.`);
        }
        return true;
    }
    // The conversation leaves the folder before it is deleted. What runs then is of the session
    // switched to: this one's `pi` no longer works.
    const session = await copyOrNew(ctx, destination, title);
    const branch = open.find(({ path }) => path === destination)?.branch ?? target;
    await switchTo(ctx, session, async (next) => {
        const removed = await removeWorktree(processRun, removal);
        if (removed) {
            await forgetReview(processRun, removal.main, source);
        }
        // Said in the conversation: a notice would be lost as the other session is drawn.
        await next.sendMessage({
            customType: FINISHED_MESSAGE,
            content:
                `The branch ${source} was integrated into ${target}${removed ? " and its worktree deleted" : ""}. ` +
                `The conversation is now in ${destination}: use the paths of this folder, not of the previous one.`,
            display: true,
            details: { target: target, removed, folder: destination, branch } satisfies FinishedDetails,
        });
    });
    return false;
}

export const drawFinished: MessageRenderer<FinishedDetails> = (message, _options, theme) => {
    const t = texts();
    const { details } = message;
    const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
    if (details) {
        const lines = [
            theme.fg("accent", theme.bold(t.finish.merged(escapeLine(details.target)))),
            theme.fg("muted", details.removed ? t.finish.removed : t.finish.kept(escapeLine(details.branch))),
            ...(details.folder ? [theme.fg("muted", t.work.moved(escapeLine(details.folder), escapeLine(details.branch)))] : []),
        ];
        box.addChild(new Text(lines.join("\n"), 0, 0));
    }
    return box;
};
