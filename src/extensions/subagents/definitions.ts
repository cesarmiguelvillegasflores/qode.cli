import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import type { Access } from "../../shared/subagents.ts";

// The subagents are Markdown files, like the rest of the methodology
// (docs/adr/0002-methodology-in-markdown.md).
export const AGENTS_FOLDER = fileURLToPath(new URL("../../../odd/agents", import.meta.url));

export interface Definition {
    name: string;
    description: string;
    // The tools it may use, if the session has them.
    tools: string[];
    // What it may change with them.
    access: Access;
    // The instructions added to its system prompt.
    prompt: string;
}

export function loadDefinitions(folder = AGENTS_FOLDER): Definition[] {
    return readdirSync(folder)
        .filter((file) => file.endsWith(".md"))
        .sort()
        .flatMap((file) => {
            const { frontmatter, body } = parseFrontmatter<Record<string, unknown>>(
                readFileSync(`${folder}/${file}`, "utf8"),
            );
            const { name, description, tools, access = "read" } = frontmatter;
            if (typeof name !== "string" || typeof description !== "string" || typeof tools !== "string") {
                return [];
            }
            if (access !== "read" && access !== "check" && access !== "write") {
                return [];
            }
            return [{ name, description, access, tools: tools.split(",").map((tool) => tool.trim()), prompt: body.trim() }];
        });
}
