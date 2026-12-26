import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// What is only in dev goes with its full address: it does not reach main.
const IN_DEV = /^https:\/\/github\.com\/cesarmiguelvillegasflores\/qode\.cli\/(?:blob|tree)\/dev\//;
const IN_MAIN = /^(?:(?:docs\/)?README(?:\.es)?\.md|CHANGELOG(?:\.es)?\.md|LICENSE|(?:assets|rules|skills|docs\/en|docs\/es)\/.+)$/;

const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const pages = (folder: string) =>
    readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" })
        .filter((name) => name.endsWith(".md"))
        .map((name) => `${folder}/${name.replaceAll("\\", "/")}`)
        .sort();

const ALL_PAGES = [
    ...["README", "CONTRIBUTING", "CHANGELOG", "docs/README"].flatMap((name) => [`${name}.md`, `${name}.es.md`]),
    ...pages("docs/en"),
    ...pages("docs/es"),
];

// Without the code blocks, where a parenthesis is not a link.
const prose = (text: string) => text.replace(/^```[^]*?^```/gm, "");

const links = (text: string) =>
    [...prose(text).matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)].map(([, oneItem, other]) => (oneItem ?? other)!);

// As GitHub puts them on each title.
const anchorIds = (text: string) =>
    [...prose(text).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title!.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"),
    );

test("no link or image in the documentation is broken", () => {
    for (const page of ALL_PAGES) {
        for (const link of links(read(page))) {
            const [path, anchorId] = link.replace(IN_DEV, "/").split("#") as [string, string?];
            if (/^[a-z]+:/.test(path)) {
                continue;
            }
            const target = path === "" ? page : path.startsWith("/") ? path.slice(1) : join(dirname(page), path);
            assert.ok(existsSync(join(ROOT, target)), `${page}: ${link}`);
            if (anchorId !== undefined) {
                assert.ok(anchorIds(read(target)).includes(anchorId), `${page}: ${link}`);
            }
        }
    }
});

test("main's pages only link among themselves to what is in main", () => {
    for (const page of ALL_PAGES.filter((theirOne) => IN_MAIN.test(theirOne))) {
        for (const link of links(read(page))) {
            const target = join(dirname(page), link.split("#")[0]!).replaceAll("\\", "/");
            assert.ok(/^(https?:|#)/.test(link) || IN_MAIN.test(target), `${page}: ${link}`);
        }
    }
});

test("every page is in both languages, with the same sections and images", () => {
    const shape = (page: string) => {
        const text = read(page);
        return {
            titles: [...prose(text).matchAll(/^(#+) /gm)].map(([, level]) => level),
            rows: (text.match(/^\|/gm) ?? []).length,
            captures: links(text).filter((link) => link.endsWith(".webp")).map((link) => link.split("/").at(-1)),
        };
    };
    const pairs = ALL_PAGES.filter((page) => page.startsWith("docs/en/") || (!page.startsWith("docs/es/") && !page.endsWith(".es.md")));
    const views = new Set<string>();
    for (const page of pairs) {
        const theirOne = page.startsWith("docs/en/")
            ? join(dirname(page), links(read(page)).find((link) => link.includes("/es/"))!).replaceAll("\\", "/")
            : page.replace(/\.md$/, ".es.md");
        views.add(theirOne);
        assert.deepEqual(shape(theirOne), shape(page), theirOne);
    }
    assert.deepEqual(pages("docs/es").filter((page) => !views.has(page)), []);
});

test("the index leads to every page", () => {
    for (const [index, folder] of [["docs/README.md", "docs/en"], ["docs/README.es.md", "docs/es"]] as const) {
        const theirItems = links(read(index)).map((link) => `docs/${link}`);
        assert.deepEqual(pages(folder).filter((page) => !theirItems.includes(page)), []);
    }
});

test("package.json's version is the latest in both changelogs", () => {
    const versionList = (file: string) => [...read(file).matchAll(/^## \[(.+?)\] - (\S+)$/gm)].map(([, version, date]) => [version, date]);
    const { version } = JSON.parse(read("package.json")) as { version: string };
    assert.deepEqual(versionList("CHANGELOG.es.md"), versionList("CHANGELOG.md"));
    assert.equal(versionList("CHANGELOG.md")[0]![0], version);
});
