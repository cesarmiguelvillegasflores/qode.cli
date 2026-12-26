import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setLanguage } from "../../src/shared/language.ts";
import { TOPICS, findTopic, filterOptions, options, searchable } from "../../src/extensions/help/topics.ts";
import { texts } from "../../src/extensions/help/texts.ts";
import { pageText, readIndex, sectionTitles } from "../../src/extensions/handbook/pages.ts";

afterEach(() => setLanguage("en"));

test("each topic is unique, has data and a text in each language", () => {
    assert.equal(new Set(TOPICS.map(({ id }) => id)).size, TOPICS.length);
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const { id, data } of TOPICS) {
            assert.ok(data.length > 100, id);
            assert.ok(texts().topics[id].title !== "", id);
            assert.ok(texts().topics[id].title !== "", id);
        }
    }
    assert.equal(findTopic("mcp")?.id, "mcp");
    assert.equal(findTopic("nothing"), undefined);
});

test("the options go by groups and asking something else is the last", () => {
    setLanguage("es");
    const list = options();
    // The topics of the first list, four submenus, the documentation and asking something else.
    assert.equal(list.length, TOPICS.filter(({ parent }) => !parent).length + 6);
    assert.deepEqual(list[0], { id: "agent", kind: "topic", group: "Lo básico", title: "¿Qué es un agente?" });
    assert.equal(list[list.findIndex(({ id }) => id === "commands") + 1]?.id, "workflow");
    assert.equal(list.at(-1)?.id, "other");
});

test("searching finds by title or id and always leaves asking something else", () => {
    const list = options();
    assert.equal(filterOptions(list, ""), list);
    const mcp = filterOptions(list, "mcp");
    assert.equal(mcp[0]?.id, "about-mcp");
    assert.equal(mcp.at(-1)?.id, "other");
    assert.equal(filterOptions(list, "provider")[0]?.id, "provider");
    assert.deepEqual(filterOptions(list, "zzzz").map(({ id }) => id), ["other"]);
});

test("skills, MCP and extensions open their own list: what to read, a lesson and the user's", () => {
    for (const section of ["skills", "mcp", "extensions"] as const) {
        const list = options(`about-${section}`);
        assert.ok(list.some(({ kind, page }) => kind === "doc" && page === `learn/${section}`), section);
        assert.ok(list.some(({ id, kind }) => kind === "topic" && id === section), section);
        assert.ok(list.some(({ id, kind }) => kind === "addons" && id === `see:${section}`), section);
        assert.equal(list.at(-1)?.id, "back");
    }
    assert.ok(options("workflow").some(({ page }) => page === "learn/odd"));
    assert.equal(new Set(searchable().map(({ id }) => id)).size, searchable().length);
});

test("every section the submenus open is in the documentation", () => {
    const pages = readIndex("en");
    for (const { page, section } of searchable()) {
        if (page !== undefined) {
            const found = pages.find(({ id }) => id === page);
            assert.ok(found, page);
            assert.ok(sectionTitles(pageText(found.file)).length >= (section ?? 0), `${page} ${section}`);
        }
    }
});
