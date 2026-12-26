import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setLanguage } from "../../src/shared/language.ts";
import { TOPICS, findTopic, filterOptions, options } from "../../src/extensions/help/topics.ts";
import { texts } from "../../src/extensions/help/texts.ts";

afterEach(() => setLanguage("en"));

test("cada tema es único, tiene datos y un texto en cada idioma", () => {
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
    assert.equal(findTopic("nada"), undefined);
});

test("las opciones van por grupos y preguntar otra cosa es la última", () => {
    setLanguage("es");
    const list = options();
    assert.equal(list.length, TOPICS.length + 1);
    assert.deepEqual(list[0], { id: "agent", group: "Lo básico", title: "¿Qué es un agente?" });
    assert.equal(list.at(-1)?.id, "other");
});

test("buscar encuentra por título o id y siempre deja preguntar otra cosa", () => {
    const list = options();
    assert.equal(filterOptions(list, ""), list);
    const mcp = filterOptions(list, "mcp");
    assert.equal(mcp[0]?.id, "mcp");
    assert.equal(mcp.at(-1)?.id, "other");
    assert.equal(filterOptions(list, "provider")[0]?.id, "provider");
    assert.deepEqual(filterOptions(list, "zzzz").map(({ id }) => id), ["other"]);
});
