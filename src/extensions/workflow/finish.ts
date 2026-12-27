import { existsSync } from "node:fs";
import type { ExtensionAPI, ExtensionCommandContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";
import { ASK_EVENT } from "../../shared/ask.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { REPOSITORY_EVENT, processRun } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { repositoryTexts } from "../../shared/offerRepository.ts";
import { ensureIdentity } from "../../shared/repository.ts";
import { SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { ShowChangesNotice } from "../../shared/files.ts";
import { carryReview, forgetReview, pendingFiles } from "../../shared/review.ts";
import { escapeLine } from "../../shared/text.ts";
import { readBase, readDocument } from "./document.ts";
import { FOLDER, readText } from "./documents.ts";
import { commitAll, defaultTarget, ignoredFiles, keepDocument, listBranches, merge, removeWorktree, uncommitted } from "./integrate.ts";
import { copySession, sessionIn, switchTo } from "./sessions.ts";
import { branchOf, readRepository } from "./worktree.ts";
import { texts } from "./texts.ts";

// What a finished task of its own branch offers: to improve it, to bring it into another branch
// and to remove its worktree. qode does it, not the model.

// The message left in the conversation that moved out of a deleted worktree.
export const FINISHED_MESSAGE = "qode:finished";

export interface FinishedDetails {
    target: string;
    removed: boolean;
    folder: string;
    branch: string;
}

// Files named in a question; the rest are counted.
const SHOWN = 10;

export interface Finishing {
    pi: ExtensionAPI;
    run: Run;
    ctx: ExtensionCommandContext;
    // The agent goes on with this work: offer all this again when it is done.
    again: (name: string) => void;
}

const list = (files: readonly string[]) =>
    [...files.slice(0, SHOWN).map((file) => `  ${escapeLine(file)}`), ...(files.length > SHOWN ? [`  … +${files.length - SHOWN}`] : [])].join("\n");

// Whether the branch of that work is open in the folder of the conversation.
export async function isFinishingHere(run: Run, folder: string, name: string) {
    const repository = await readRepository(run, folder);
    return repository?.copies.some(({ path, branch }) => branch === branchOf(name) && path === repository.root) === true;
}

export async function finishWork({ pi, run, ctx, again }: Finishing, name: string) {
    const t = texts().finish;
    const repository = await readRepository(run, ctx.cwd);
    const source = branchOf(name);
    const copy = repository?.copies.find(({ branch }) => branch === source);
    const text = copy && readText(copy.path, name);
    if (!repository || !copy || text === undefined) {
        ctx.ui.notify(t.noBranch, "info");
        return;
    }
    const title = readDocument(text).title || name;
    const branches = (await listBranches(run, copy.path)).filter((branch) => branch !== source);
    const target = defaultTarget(branches, readBase(text), source);
    const ask = (question: string, choices: string[]) => {
        pi.events.emit(ASK_EVENT, undefined);
        return ctx.ui.select(question, choices, { blockedKind: "question" });
    };
    const here = repository.root === copy.path;

    // The agent works in the worktree: if the conversation is elsewhere, it goes there first.
    async function tell(message: string) {
        if (here) {
            again(name);
            pi.sendUserMessage(message);
        } else {
            await switchTo(ctx, await sessionIn(ctx, copy!.path), (next) => next.sendUserMessage(message));
        }
    }

    const into = target === undefined ? undefined : t.into(escapeLine(target));
    const answer = await ask(t.question(escapeLine(title), source), [
        t.improve,
        ...(into ? [into] : []),
        ...(branches.length > 0 ? [t.intoOther] : []),
        t.leave,
    ]);
    if (answer === t.improve) {
        const wanted = (await ctx.ui.input(t.improvePrompt, ""))?.trim();
        if (wanted) {
            await tell(wanted);
        }
        return;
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
        return;
    }

    const changed = await uncommitted(run, copy.path);
    if (changed.length > 0 && (await ask(`${t.uncommitted}\n${list(changed)}`, [t.commit, t.cancel])) !== t.commit) {
        return;
    }
    // A commit and a merge commit need it.
    const identity = repositoryTexts().identity;
    if (!(await ensureIdentity(run, copy.path, (what) => ctx.ui.input(identity[what], "")))) {
        return;
    }
    if (changed.length > 0 && !(await commitAll(run, copy.path, title))) {
        ctx.ui.notify(t.commitFailed, "error");
        return;
    }
    const result = await merge(run, repository, source, chosen);
    const safe = escapeLine(chosen);
    if (result.kind === "dirty") {
        ctx.ui.notify(t.dirty(safe, escapeLine(abbreviateFolder(result.folder))), "warning");
        return;
    }
    if (result.kind === "failed") {
        ctx.ui.notify(t.failed(safe), "error");
        return;
    }
    if (result.kind === "conflict") {
        const resolve = t.resolve(source);
        if ((await ask(t.conflict(source, safe), [resolve, t.leave])) === resolve) {
            await tell(
                `Merge the branch ${chosen} into this one (${source}), resolve the conflicts keeping what both ` +
                    `sides did, run what checks it and commit. Do not change ${chosen}.`,
            );
        }
        return;
    }
    pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
    ctx.ui.notify(t.merged(safe), "info");
    await carryReview(run, copy.path, chosen);

    const ignored = await ignoredFiles(run, copy.path);
    const warning = ignored.length > 0 ? `\n\n${t.ignored}\n${list(ignored)}` : "";
    // What was not seen stays listed in the target, but this is the moment to see it here.
    const unseen = (await pendingFiles(run, copy.path)).filter(({ path }) => !path.startsWith(`${FOLDER}/`)).length;
    const pending = unseen > 0 ? `\n\n${t.unreviewed(unseen, safe)}` : "";
    const removing = await ask(`${t.remove(source)}${pending}${warning}`, [...(unseen > 0 ? [t.reviewFirst] : []), t.delete, t.keep]);
    if (removing === t.reviewFirst) {
        ctx.ui.notify(t.reviewThen, "info");
        pi.events.emit(SHOW_CHANGES_EVENT, {} satisfies ShowChangesNotice);
    }
    if (removing !== t.delete) {
        return;
    }
    const open = (await readRepository(run, ctx.cwd))!.copies;
    const destination = open.find(({ branch, path }) => branch === chosen && path !== copy.path)?.path ?? repository.main;
    keepDocument(copy.path, destination, name);
    const removal = { main: repository.main, worktree: copy.path, branch: source, into: chosen };
    if (!here) {
        const removed = await removeWorktree(run, removal);
        if (removed) {
            await forgetReview(run, repository.main, source);
        }
        ctx.ui.notify(removed ? t.removed : t.notRemoved, "info");
        return;
    }
    // The conversation leaves the folder before it is deleted. What runs then is of the session
    // switched to: this one's `pi` no longer works. A conversation without messages has no file
    // to copy.
    const file = ctx.sessionManager.getSessionFile();
    const session = file && existsSync(file) ? copySession(ctx, destination, title) : await sessionIn(ctx, destination);
    const branch = open.find(({ path }) => path === destination)?.branch ?? chosen;
    await switchTo(ctx, session, async (next) => {
        const removed = await removeWorktree(processRun, removal);
        if (removed) {
            await forgetReview(processRun, removal.main, source);
        }
        // Said in the conversation: a notice would be lost as the other session is drawn.
        await next.sendMessage({
            customType: FINISHED_MESSAGE,
            content:
                `The branch ${source} was integrated into ${chosen}${removed ? " and its worktree deleted" : ""}. ` +
                `The conversation is now in ${destination}: use the paths of this folder, not of the previous one.`,
            display: true,
            details: { target: chosen, removed, folder: destination, branch } satisfies FinishedDetails,
        });
    });
}

export const drawFinished: MessageRenderer<FinishedDetails> = (message, _options, theme) => {
    const t = texts();
    const { details } = message;
    const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
    if (details) {
        const lines = [
            theme.fg("accent", theme.bold(t.finish.merged(escapeLine(details.target)))),
            theme.fg("muted", details.removed ? t.finish.removed : t.finish.notRemoved),
            theme.fg("muted", t.work.moved(escapeLine(details.folder), escapeLine(details.branch))),
        ];
        box.addChild(new Text(lines.join("\n"), 0, 0));
    }
    return box;
};
