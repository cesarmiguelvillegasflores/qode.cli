import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import type { Load } from "../dwell.ts";
import { getJson, list, record, text } from "./fetch.ts";
import type { Fetcher } from "./fetch.ts";
import type { FoundSkill } from "./skillSearch.ts";

// The SKILL.md of what was searched, to read it without downloading the skill. It is the copy
// skills.sh keeps: what is reviewed and installed still comes from the repository.

export interface Manifest {
    description: string;
    body: string;
}

function parse(contents: string): Manifest {
    const written = contents.replace(/\r\n/g, "\n");
    try {
        const { frontmatter, body } = parseFrontmatter<{ description?: unknown }>(written);
        return { description: text(frontmatter.description), body: body.trim() };
    } catch {
        return { description: "", body: written.trim() };
    }
}

// Not a documented API either, like the search.
export async function readManifest({ repo, skill }: FoundSkill, signal: AbortSignal, fetcher?: Fetcher): Promise<Manifest> {
    // The only names that encoding leaves able to change the address.
    if (skill === "." || skill === "..") {
        throw new Error("not the name of a skill");
    }
    const answer = record(await getJson(`https://skills.sh/api/download/${repo}/${encodeURIComponent(skill)}`, signal, fetcher));
    const contents = text(list(answer["files"]).find(({ path }) => path === "SKILL.md")?.["contents"]);
    if (!contents) {
        throw new Error("no SKILL.md");
    }
    return parse(contents);
}

// Those of one search, each asked for once unless it failed.
export function createPreviews(fetcher?: Fetcher) {
    const known = new Map<FoundSkill, Manifest | "failed">();
    return {
        get: (found: FoundSkill) => known.get(found) ?? "waiting",
        // What asks for it, or undefined if it is already here.
        load(found: FoundSkill): Load | undefined {
            const before = known.get(found);
            if (before && before !== "failed") {
                return undefined;
            }
            return async (signal) => {
                try {
                    known.set(found, await readManifest(found, signal, fetcher));
                } catch {
                    // Left before it arrived is not a failure.
                    if (!signal.aborted) {
                        known.set(found, "failed");
                    }
                }
            };
        },
    };
}

export type Preview = ReturnType<ReturnType<typeof createPreviews>["get"]>;
