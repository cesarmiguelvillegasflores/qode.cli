import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { TEMAS, buscarTema, filtrarOpciones, opciones } from "../../src/extensiones/ayuda/temas.ts";
import { textos } from "../../src/extensiones/ayuda/textos.ts";

afterEach(() => ponerIdioma("en"));

test("cada tema es único, tiene datos y un texto en cada idioma", () => {
    assert.equal(new Set(TEMAS.map(({ id }) => id)).size, TEMAS.length);
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const { id, datos } of TEMAS) {
            assert.ok(datos.length > 100, id);
            assert.ok(textos().temas[id].titulo !== "", id);
            assert.ok(textos().temas[id].resumen !== "", id);
        }
    }
    assert.equal(buscarTema("mcp")?.id, "mcp");
    assert.equal(buscarTema("nada"), undefined);
});

test("las opciones van por grupos y preguntar otra cosa es la última", () => {
    ponerIdioma("es");
    const lista = opciones();
    assert.equal(lista.length, TEMAS.length + 1);
    assert.deepEqual(lista[0], { id: "agente", grupo: "Lo básico", titulo: "¿Qué es un agente?" });
    assert.equal(lista.at(-1)?.id, "otra");
});

test("buscar encuentra por título o id y siempre deja preguntar otra cosa", () => {
    const lista = opciones();
    assert.equal(filtrarOpciones(lista, ""), lista);
    const mcp = filtrarOpciones(lista, "mcp");
    assert.equal(mcp[0]?.id, "mcp");
    assert.equal(mcp.at(-1)?.id, "otra");
    assert.equal(filtrarOpciones(lista, "provider")[0]?.id, "proveedor");
    assert.deepEqual(filtrarOpciones(lista, "zzzz").map(({ id }) => id), ["otra"]);
});
