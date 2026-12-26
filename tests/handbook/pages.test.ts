import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { pageText, readIndex, sectionTitles } from "../../src/extensions/handbook/pages.ts";

const english = readIndex("en");
const spanish = readIndex("es");

test("both languages have the same pages, under the same names", () => {
    assert.ok(english.length > 15);
    assert.deepEqual(
        spanish.map(({ id }) => id),
        english.map(({ id }) => id),
    );
    assert.ok([...english, ...spanish].every(({ file, title, section }) => existsSync(file) && title && section));
    for (const id of ["learn/odd", "learn/skills", "learn/mcp", "learn/extensions"]) {
        assert.ok(english.some((page) => page.id === id), id);
    }
});

test("a page is read without the links to other pages nor the images", () => {
    for (const page of [...english, ...spanish]) {
        const text = pageText(page.file);
        assert.match(text, /^# /, page.file);
        assert.doesNotMatch(text.replace(/^```[^]*?^```/gm, ""), /!\[|\]\((?!https?:)/, page.file);
    }
});

test("the sections of the pages the help opens are the same in both languages", () => {
    const count = (pages: typeof english, id: string) => sectionTitles(pageText(pages.find((page) => page.id === id)!.file)).length;
    for (const id of ["learn/odd", "learn/skills", "learn/mcp", "learn/extensions"]) {
        assert.equal(count(spanish, id), count(english, id), id);
    }
});
