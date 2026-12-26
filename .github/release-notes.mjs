// The text of a GitHub release, with what both changelogs say about that version:
// node .github/release-notes.mjs 0.5.0
import { readFileSync } from "node:fs";

const version = process.argv[2];

const section = (file) => {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    const [, rest] = text.split(`\n## [${version}] - `);
    if (rest === undefined) {
        throw new Error(`${file} has no version ${version}`);
    }
    // Without the date, on the same line, or the links at the end.
    const [date, ...lines] = rest.split(/\n## \[|\n\[[\d.]+\]: /)[0].split("\n");
    return { date, body: lines.join("\n").trim() };
};

const [en, es] = [section("CHANGELOG.md"), section("CHANGELOG.es.md")];
console.log(`_${en.date}_ · [Español](#español)\n\n${en.body}\n\n---\n\n## Español\n\n${es.body}`);
