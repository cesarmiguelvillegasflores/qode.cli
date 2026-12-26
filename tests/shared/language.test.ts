import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { crearTextos, esIdioma, ponerIdioma } from "../../src/shared/language.ts";

afterEach(() => ponerIdioma("en"));

test("los textos siguen al idioma activo, sin volver a crearlos", () => {
    const textos = crearTextos({ en: { hola: "hello" }, es: { hola: "hola" } });
    assert.equal(textos().hola, "hello");
    ponerIdioma("es");
    assert.equal(textos().hola, "hola");
});

test("el typecheck rechaza una traducción incompleta", () => {
    // @ts-expect-error falta «b» en español
    crearTextos({ en: { a: "a", b: "b" }, es: { a: "a" } });
});

test("solo reconoce los idiomas que hay", () => {
    assert.ok(esIdioma("es"));
    for (const valor of ["fr", "", undefined, null, 1]) {
        assert.equal(esIdioma(valor), false);
    }
});
