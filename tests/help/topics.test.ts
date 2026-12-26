import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setLanguage } from "../../src/shared/language.ts";
import { TOPICS, findTopic, filterOptions, options } from "../../src/extensions/help/topics.ts";
import { texts } from "../../src/extensions/help/texts.ts";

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
    // The topics of the first list, the workflow's submenu and asking something else.
    assert.equal(list.length, TOPICS.filter(({ parent }) => !parent).length + 2);
    assert.deepEqual(list[0], { id: "agent", kind: "topic", group: "Lo básico", title: "¿Qué es un agente?" });
    assert.equal(list[list.findIndex(({ id }) => id === "commands") + 1]?.id, "workflow");
    assert.equal(list.at(-1)?.id, "other");
});

test("searching finds by title or id and always leaves asking something else", () => {
    const list = options();
    assert.equal(filterOptions(list, ""), list);
    const mcp = filterOptions(list, "mcp");
    assert.equal(mcp[0]?.id, "mcp");
    assert.equal(mcp.at(-1)?.id, "other");
    assert.equal(filterOptions(list, "provider")[0]?.id, "provider");
    assert.deepEqual(filterOptions(list, "zzzz").map(({ id }) => id), ["other"]);
});
