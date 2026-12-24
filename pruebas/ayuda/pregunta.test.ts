import assert from "node:assert/strict";
import { test } from "node:test";
import { crearPregunta } from "../../src/extensiones/ayuda/pregunta.ts";
import { buscarTema } from "../../src/extensiones/ayuda/temas.ts";

test("la pregunta libre va tal cual", () => {
    const pregunta = "¿Cómo deshago\nlo último?";
    const texto = crearPregunta(pregunta, "es");
    assert.ok(texto.startsWith(`The user opened qode.cli's help and asks: ${pregunta}\n`));
    assert.match(texto, /Spanish/);
    // Con todos los datos, para no inventar.
    assert.ok(texto.includes(buscarTema("sesiones")!.datos));
});
