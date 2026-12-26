import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The methodology is Markdown files at the package's root, to read and change it without
// touching code (docs/adr/0002-methodology-in-markdown.md).
const ROOT = new URL("../../../", import.meta.url);

// The rules that always go in the prompt.
export function readRules() {
    return readFileSync(new URL("rules/workflow.md", ROOT), "utf8").trim();
}

// What the model reads only when it needs it.
export const SKILLS_FOLDER = fileURLToPath(new URL("skills", ROOT));
