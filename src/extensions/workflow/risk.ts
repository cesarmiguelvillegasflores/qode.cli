import { relative, sep } from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { SUBAGENT_TOOL, VERIFIER_AGENT } from "../../shared/subagents.ts";
import type { Run, Verdict } from "../../shared/subagents.ts";

// What makes a large task risky enough that someone else has to check it before it is closed.
// The model says so, and the paths it edited can say it too.

export type RiskKind = "security" | "data" | "delivery";

const PATHS: [RiskKind, RegExp][] = [
    // "author" is not "authorization", and design tokens or a tokenizer are no secret.
    ["security", /auth(?!or(?!i[sz]))|(?<!design[-_.]?)token(?!i[sz])|session|login|password|passwd|permission|secret|credential|security|crypto/],
    ["data", /(^|\/)migrations?\/|\.sql$|(^|\/)schema\.[a-z]+$/],
    [
        "delivery",
        /^\.github\/workflows\/|(^|\/)(dockerfile|docker-compose[^/]*|\.gitlab-ci\.yml|package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|requirements\.txt|cargo\.toml|go\.mod)$/,
    ],
];
// Changing these breaks nothing that runs.
const HARMLESS = /(^|\/)(tests?|docs?|__tests__)\/|\.(md|txt)$|\.(test|spec)\.[a-z]+$/;

/** The files, from the project's folder, that are risky to have changed, and why. */
export function riskyPaths(paths: readonly string[], project: string) {
    return paths.flatMap((path) => {
        const shown = relative(project, path).split(sep).join("/");
        const lower = shown.toLowerCase();
        // requirements.txt is no prose.
        const kind =
            HARMLESS.test(lower) && !lower.endsWith("requirements.txt")
                ? undefined
                : PATHS.find(([, pattern]) => pattern.test(lower))?.[0];
        return kind ? [{ path: shown, kind }] : [];
    });
}

/**
 * What verifiers concluded since the agent or a writer last edited a file, if any has looked.
 * What changes through `bash` cannot be known.
 */
export function verdictSinceEdits(entries: readonly SessionEntry[]) {
    let verdict: Verdict | undefined;
    for (const entry of entries) {
        if (entry.type !== "message" || entry.message.role !== "toolResult" || entry.message.isError) {
            continue;
        }
        const { toolName, details } = entry.message;
        if (toolName === "edit" || toolName === "write") {
            verdict = undefined;
        } else if (toolName === SUBAGENT_TOOL) {
            const runs = (details as { runs?: unknown } | undefined)?.runs;
            const list = Array.isArray(runs) ? (runs as Run[]) : [];
            const checks = list.filter((run) => run.agent === VERIFIER_AGENT && run.status === "done");
            // One sent along with writers may have looked before they were done.
            if (list.some((run) => run.edited?.length)) {
                verdict = undefined;
            } else if (checks.length > 0) {
                verdict = checks.every((run) => run.verdict === "verified")
                    ? "verified"
                    : checks.some((run) => run.verdict === "problems")
                      ? "problems"
                      : "unchecked";
            }
        }
    }
    return verdict;
}
