import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { Language } from "./language.ts";

// The guides the model follows, for whoever wants to read them, and the user's own rules.

// The methodology, at the package's root (docs/adr/0002-methodology-in-markdown.md).
export const ODD_FOLDER = fileURLToPath(new URL("../../odd", import.meta.url));

// Each guide and its file in `odd/`. The model reads these; `odd/es/` mirrors them for the user.
export const GUIDES = {
    rules: "rules.md",
    "large-task": "skills/qode-large-task/SKILL.md",
    verify: "skills/qode-verify/SKILL.md",
    review: "skills/qode-review/SKILL.md",
    "pull-request": "skills/qode-pull-request/SKILL.md",
    explorer: "agents/explorer.md",
    writer: "agents/writer.md",
    verifier: "agents/verifier.md",
    "review-risk": "agents/review-risk.md",
    "review-reliability": "agents/review-reliability.md",
    "review-resilience": "agents/review-resilience.md",
    "review-readability": "agents/review-readability.md",
} as const;

export type GuideId = keyof typeof GUIDES;

export function guidePath(id: GuideId, language: Language) {
    return join(ODD_FOLDER, ...(language === "en" ? [] : [language]), ...GUIDES[id].split("/"));
}

// What of a guide is read by a person: without the mark of the translation and the header pi
// reads.
export function guideText(file: string) {
    return file
        .replace(/\r\n/g, "\n")
        .replace(/^\s*<!--[^]*?-->\n/, "")
        .replace(/^---\n[^]*?\n---\n/, "")
        .trim();
}

// The user's own rules, for all their projects, in any language.
export const userRulesPath = () => join(getAgentDir(), "qode-rules.md");

// They go in every request.
export const RULES_LIMIT = 20_000;

// What of them is sent: not the comments, and nothing if nothing is left.
export function readUserRules(path = userRulesPath()): string | undefined {
    let file: string;
    try {
        file = readFileSync(path, "utf8");
    } catch {
        return undefined;
    }
    const written = file.replace(/\r\n/g, "\n").replace(/<!--[^]*?-->/g, "").trim();
    if (written === "") {
        return undefined;
    }
    return written.length > RULES_LIMIT
        ? `${written.slice(0, RULES_LIMIT)}\n[The rest of the file is too long to be sent: tell the user.]`
        : written;
}

// What the model reads is in English and is not translated; the rules, as the user wrote them.
export function userRulesSection(path = userRulesPath()) {
    const rules = readUserRules(path);
    return rules === undefined
        ? undefined
        : "The user's own rules, written by them. They take precedence over qode's workflow; a project's own " +
              `context files are more specific and win over them.\n\n${rules}`;
}

// With what explains it, the first time. Never over what is there.
export function createUserRules(template: string, path = userRulesPath()) {
    mkdirSync(dirname(path), { recursive: true });
    try {
        writeFileSync(path, template, { flag: "wx" });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
            throw error;
        }
    }
    return path;
}
