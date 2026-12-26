import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import type { Language } from "../../shared/language.ts";

// The user documentation, the same pages as on GitHub: `docs/`, indexed by its README.
export const DOCS_FOLDER = fileURLToPath(new URL("../../../docs", import.meta.url));

export interface Page {
    // The path of the English one without ".md", such as "learn/skills": the same in every
    // language.
    id: string;
    section: string;
    title: string;
    summary: string;
    file: string;
}

const read = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

// The pages of the index, in its order: the "- [Title](es/…/page.md): summary." of each "##".
// What points elsewhere (the changelog, what is only for contributors) is left out.
export function readIndex(language: Language, root = DOCS_FOLDER): Page[] {
    const index = read(join(root, language === "en" ? "README.md" : `README.${language}.md`));
    const pages: Page[] = [];
    let section = "";
    for (const line of index.split("\n")) {
        const heading = /^## (.+)$/.exec(line);
        if (heading) {
            section = heading[1]!;
            continue;
        }
        const entry = /^- \[([^\]]+)\]\(((?:en|es)\/[^)]+\.md)\):\s*(.*)$/.exec(line);
        if (!entry) {
            continue;
        }
        const [, title, path, summary] = entry;
        const file = join(root, ...path!.split("/"));
        const id = language === "en" ? path!.slice("en/".length, -".md".length) : englishId(path!, read(file));
        pages.push({ id, section, title: title!, summary: summary!, file });
    }
    return pages;
}

// A translated page links to the English one in its first line.
function englishId(path: string, page: string) {
    const link = /\]\((\.\.\/[^)]*en\/[^)]+)\.md\)/.exec(page.split("\n", 1)[0]!);
    return link ? posix.join(posix.dirname(path), link[1]!).replace(/^en\//, "") : path;
}

// What of a page is read in the terminal: without the line that leads to other pages, the
// images and the addresses of the links within the repository.
export function pageText(file: string) {
    return read(file)
        .replace(/^\[(?:Documentation|Documentación)\]\([^\n]*\n/, "")
        .replace(/^!\[[^\]]*\]\([^)]*\)\n?/gm, "")
        .replace(/^<[^\n]*>\n?/gm, "")
        .replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, "$1")
        .replace(/\n---\n\n←[^\n]*\n?$/, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

// The titles of its `##` sections, as they are read.
export function sectionTitles(text: string) {
    const prose = text.replace(/^```[^]*?^```/gm, "");
    return [...prose.matchAll(/^## (.+)$/gm)].map(([, title]) => title!.replace(/[`*_]/g, ""));
}
