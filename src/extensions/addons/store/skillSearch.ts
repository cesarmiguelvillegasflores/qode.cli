import { getJson, list, record, text } from "./fetch.ts";
import type { Fetcher } from "./fetch.ts";

// The skills of the store: Anthropic's, and what skills.sh finds. Each one is a folder of a
// GitHub repository.

export interface FoundSkill {
    // "owner/repository".
    repo: string;
    // The skill's folder or its name in the repository.
    skill: string;
    installs?: number | undefined;
    featured: boolean;
}

const FEATURED = [
    "pdf",
    "docx",
    "xlsx",
    "pptx",
    "frontend-design",
    "webapp-testing",
    "mcp-builder",
    "web-artifacts-builder",
    "canvas-design",
    "theme-factory",
    "internal-comms",
    "doc-coauthoring",
];

export const FEATURED_SKILLS: readonly FoundSkill[] = FEATURED.map((skill) => ({
    repo: "anthropics/skills",
    skill,
    featured: true,
}));

// Nothing that git or an address could read as something else.
const REPO = /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9_][\w.-]*$/;

export const repoUrl = (repo: string) => `https://github.com/${repo}.git`;

// skills.sh's search is not a documented API: if it changes, the featured ones remain.
export async function searchSkills(query: string, signal: AbortSignal, fetcher?: Fetcher): Promise<FoundSkill[]> {
    const url = `https://skills.sh/api/search?${new URLSearchParams({ q: query, limit: "40" })}`;
    const answer = record(await getJson(url, signal, fetcher));
    return list(answer["skills"]).flatMap((found) => {
        const repo = text(found["source"]);
        const skill = text(found["skillId"]) || text(found["name"]);
        return REPO.test(repo) && skill
            ? [{ repo, skill, installs: Number(found["installs"]) || undefined, featured: false }]
            : [];
    });
}
