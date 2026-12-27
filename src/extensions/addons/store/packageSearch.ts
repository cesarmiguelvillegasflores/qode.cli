import { getJson, list, record, text } from "./fetch.ts";
import type { Fetcher } from "./fetch.ts";

// The packages for pi published in npm: extensions, skills, prompts and themes. Nothing in
// that list is reviewed.

export interface FoundPackage {
    name: string;
    version: string;
    description: string;
    publisher: string;
    // In the last month.
    downloads: number;
}

// Never starting with "-", which would read as an option of npm.
const NAME = /^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i;
const SHOWN = 30;

// Without words, the most downloaded ones.
export async function searchPackages(query: string, signal: AbortSignal, fetcher?: Fetcher): Promise<FoundPackage[]> {
    const words = `keywords:pi-package ${query}`.trim();
    const url = `https://registry.npmjs.org/-/v1/search?${new URLSearchParams({ text: words, size: "250" })}`;
    const answer = record(await getJson(url, signal, fetcher));
    return list(answer["objects"])
        .flatMap((object) => {
            const found = record(object["package"]);
            const name = text(found["name"]);
            return NAME.test(name)
                ? [
                      {
                          name,
                          version: text(found["version"]),
                          description: text(found["description"]),
                          publisher: text(record(found["publisher"])["username"]),
                          downloads: Number(record(object["downloads"])["monthly"]) || 0,
                      },
                  ]
                : [];
        })
        .sort((a, b) => b.downloads - a.downloads)
        .slice(0, SHOWN);
}
