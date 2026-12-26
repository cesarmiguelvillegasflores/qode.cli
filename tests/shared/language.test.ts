import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createTexts, isLanguage, setLanguage } from "../../src/shared/language.ts";

afterEach(() => setLanguage("en"));

test("los textos siguen al idioma activo, sin volver a crearlos", () => {
    const texts = createTexts({ en: { hello: "hello" }, es: { hello: "hola" } });
    assert.equal(texts().hello, "hello");
    setLanguage("es");
    assert.equal(texts().hello, "hola");
});

test("el typecheck rechaza una traducción incompleta", () => {
    // @ts-expect-error falta «b» en español
    createTexts({ en: { a: "a", b: "b" }, es: { a: "a" } });
});

test("solo reconoce los idiomas que hay", () => {
    assert.ok(isLanguage("es"));
    for (const value of ["fr", "", undefined, null, 1]) {
        assert.equal(isLanguage(value), false);
    }
});
