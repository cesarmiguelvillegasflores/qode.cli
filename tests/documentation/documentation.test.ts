import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// Lo que solo está en dev va con su dirección completa: a main no llega.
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

// Sin los bloques de código, donde un paréntesis no es un enlace.
const prose = (text: string) => text.replace(/^```[^]*?^```/gm, "");

const links = (text: string) =>
    [...prose(text).matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)].map(([, oneItem, other]) => (oneItem ?? other)!);

// Como los pone GitHub en cada título.
const anchorIds = (text: string) =>
    [...prose(text).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title!.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"),
    );

test("ningún enlace ni imagen de la documentación está roto", () => {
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

test("las páginas de main solo enlazan entre ellas lo que hay en main", () => {
    for (const page of ALL_PAGES.filter((theirOne) => IN_MAIN.test(theirOne))) {
        for (const link of links(read(page))) {
            const target = join(dirname(page), link.split("#")[0]!).replaceAll("\\", "/");
            assert.ok(/^(https?:|#)/.test(link) || IN_MAIN.test(target), `${page}: ${link}`);
        }
    }
});

test("cada página está en los dos idiomas, con los mismos apartados e imágenes", () => {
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

test("el índice lleva a todas las páginas", () => {
    for (const [index, folder] of [["docs/README.md", "docs/en"], ["docs/README.es.md", "docs/es"]] as const) {
        const theirItems = links(read(index)).map((link) => `docs/${link}`);
        assert.deepEqual(pages(folder).filter((page) => !theirItems.includes(page)), []);
    }
});

test("la versión de package.json es la última de los dos registros de cambios", () => {
    const versionList = (file: string) => [...read(file).matchAll(/^## \[(.+?)\] - (\S+)$/gm)].map(([, version, date]) => [version, date]);
    const { version } = JSON.parse(read("package.json")) as { version: string };
    assert.deepEqual(versionList("CHANGELOG.es.md"), versionList("CHANGELOG.md"));
    assert.equal(versionList("CHANGELOG.md")[0]![0], version);
});
