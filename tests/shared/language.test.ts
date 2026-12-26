import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createTexts, isLanguage, setLanguage } from "../../src/shared/language.ts";

afterEach(() => setLanguage("en"));

test("the texts follow the active language, without creating them again", () => {
    const texts = createTexts({ en: { hello: "hello" }, es: { hello: "hola" } });
    assert.equal(texts().hello, "hello");
    setLanguage("es");
    assert.equal(texts().hello, "hola");
});

test("the typecheck rejects an incomplete translation", () => {
    // @ts-expect-error "b" is missing in Spanish
    createTexts({ en: { a: "a", b: "b" }, es: { a: "a" } });
});

test("only recognizes the languages there are", () => {
    assert.ok(isLanguage("es"));
    for (const value of ["fr", "", undefined, null, 1]) {
        assert.equal(isLanguage(value), false);
    }
});
