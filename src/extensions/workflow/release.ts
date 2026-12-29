import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { ASK_EVENT } from "../../shared/ask.ts";
import { REPOSITORY_EVENT, git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { repositoryTexts } from "../../shared/offerRepository.ts";
import { ensureIdentity } from "../../shared/repository.ts";
import { escapeLine } from "../../shared/text.ts";
import { CAUTIOUS } from "../../shared/worktrees.ts";
import { listBranches, listFiles, uncommitted } from "./integrate.ts";
import { mergeAsking, report } from "./merging.ts";
import type { Ask } from "./merging.ts";
import { readRepository } from "./worktree.ts";
import { texts } from "./texts.ts";

// Passing what was tried on `dev` to `main`, which keeps what can go to production. Only when
// the user asks, never on qode's own, and nothing is pushed.

const DEV = "dev";

export const productionBranch = (branches: readonly string[]) =>
    branches.includes(DEV) ? ["main", "master"].find((name) => branches.includes(name)) : undefined;

// The commits of `to` that `from` does not have, without the merges a release leaves in `main`
// and without those cherry-picked to the other side.
async function missing(run: Run, folder: string, from: string, to: string) {
    const output = await git(run, folder, [
        ...CAUTIOUS,
        "log",
        "--no-merges",
        "--cherry-pick",
        "--right-only",
        "--format=%h %s",
        `${from}...${to}`,
    ]);
    if (output === undefined) {
        throw new Error("git log failed.");
    }
    return output.split("\n").filter(Boolean);
}

export interface Releasing {
    pi: ExtensionAPI;
    run: Run;
    ctx: ExtensionCommandContext;
}

export async function releaseWork({ pi, run, ctx }: Releasing) {
    const t = texts().release;
    const repository = await readRepository(run, ctx.cwd);
    const main = repository && productionBranch(await listBranches(run, repository.root));
    if (!repository || !main) {
        ctx.ui.notify(t.noBranches, "info");
        return;
    }
    const ask: Ask = (question, choices) => {
        pi.events.emit(ASK_EVENT, undefined);
        return ctx.ui.select(question, choices, { blockedKind: "question" });
    };
    const identify = () => {
        const identity = repositoryTexts().identity;
        return ensureIdentity(run, repository.root, (what) => ctx.ui.input(identity[what], ""));
    };
    const merging = { pi, run, ctx, ask, repository };

    // Something went straight to main: it is tried on dev before going on.
    const behind = await missing(run, repository.root, DEV, main);
    if (behind.length > 0) {
        const bring = t.bring(main);
        if ((await ask(`${t.behind(main, behind.length)}\n${listFiles(behind)}`, [bring, texts().finish.cancel])) !== bring) {
            return;
        }
        if (!(await identify())) {
            return;
        }
        const result = await mergeAsking({ ...merging, source: main, target: DEV });
        if (result === "conflict") {
            report(
                pi,
                texts().finish.conflict(main, DEV),
                `The changes of ${main} conflict with ${DEV}. Nothing changed. If the user asks, merge ${main} into ` +
                    `${DEV}, resolve the conflicts keeping what both sides did, run what checks it and commit.`,
            );
        } else if (result === "merged") {
            pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
            ctx.ui.notify(t.brought(main), "info");
        }
        return;
    }

    const commits = await missing(run, repository.root, main, DEV);
    if (commits.length === 0) {
        ctx.ui.notify(t.nothing(main), "info");
        return;
    }
    const open = repository.copies.find(({ branch }) => branch === DEV);
    const left = open ? await uncommitted(run, open.path) : [];
    const question = [
        `${t.question(main, commits.length)}\n${listFiles(commits)}`,
        ...(left.length > 0 ? [t.left(left.length)] : []),
    ].join("\n\n");
    const pass = t.pass(main);
    if ((await ask(question, [pass, texts().finish.cancel])) !== pass || !(await identify())) {
        return;
    }
    const result = await mergeAsking({ ...merging, source: DEV, target: main });
    if (result === "conflict") {
        report(pi, texts().finish.conflict(DEV, main), `${DEV} conflicts with ${main}. Nothing changed.`);
    } else if (result === "merged") {
        pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
        report(
            pi,
            t.passed(escapeLine(main), commits.length),
            `qode integrated ${DEV} into ${main} (${commits.length} commits). Nothing was pushed.`,
        );
    }
}
