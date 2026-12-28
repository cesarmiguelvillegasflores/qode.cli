import type { ExtensionAPI, ExtensionCommandContext, MessageRenderer } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";
import type { Run } from "../../shared/git.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { listFiles, merge } from "./integrate.ts";
import type { Merged } from "./integrate.ts";
import type { Repository } from "./worktree.ts";
import { texts } from "./texts.ts";

// A merge with what it takes from the user and from the model: it asks about the files in the
// way, and writes in the conversation why it did not go through. A notice is not enough: the
// model does not see it, and answered as if nothing had been tried.

export const PROBLEM_MESSAGE = "qode:integration-failed";

export interface ProblemDetails {
    said: string;
}

export type Ask = (question: string, choices: string[]) => Promise<string | undefined>;

// `said` is for the user; `told`, in English, for the model.
export function report(pi: ExtensionAPI, said: string, told: string) {
    pi.sendMessage({ customType: PROBLEM_MESSAGE, content: told, display: true, details: { said } satisfies ProblemDetails });
}

export const drawProblem: MessageRenderer<ProblemDetails> = (message, _options, theme) => {
    const box = new Box(1, 1, (text) => theme.bg("customMessageBg", text));
    if (message.details) {
        box.addChild(new Text(theme.fg("warning", escapeText(message.details.said)), 0, 0));
    }
    return box;
};

export interface Merging {
    pi: ExtensionAPI;
    run: Run;
    ctx: ExtensionCommandContext;
    ask: Ask;
    repository: Repository;
    source: string;
    target: string;
}

// A conflict is left to whoever called, who knows where it can be solved.
export async function mergeAsking({ pi, run, ask, repository, source, target }: Merging): Promise<Merged["kind"]> {
    const t = texts().finish;
    const safe = escapeLine(target);
    let result = await merge(run, repository, source, target);
    if (result.kind === "untracked" && result.different.length === 0) {
        const question = `${t.identical(escapeLine(abbreviateFolder(result.folder)), safe)}\n${listFiles(result.same)}`;
        if ((await ask(question, [t.replace, t.cancel])) === t.replace) {
            result = await merge(run, repository, source, target, true);
        }
    }
    const failed = (said: string, why: string) =>
        report(pi, said, `qode could not integrate ${source} into ${target}: ${why} Nothing changed.`);
    switch (result.kind) {
        case "dirty":
            failed(
                `${t.dirty(safe, escapeLine(abbreviateFolder(result.folder)))}\n${listFiles(result.files)}`,
                `${result.folder}, where ${target} is open, has uncommitted changes in ${result.files.join(", ")}.`,
            );
            break;
        case "untracked": {
            const files = [...result.different, ...result.same];
            failed(
                `${t.blocked(safe, escapeLine(abbreviateFolder(result.folder)))}\n${listFiles(files)}`,
                `in ${result.folder} these files are not in git and ${source} brings them: ${files.join(", ")}` +
                    (result.different.length > 0 ? ` (with other content: ${result.different.join(", ")})` : "") +
                    ". Do not delete or move them yourself: ask the user what to do with them.",
            );
            break;
        }
        case "failed":
            failed(t.failed(safe), "git refused the merge.");
            break;
    }
    return result.kind;
}
