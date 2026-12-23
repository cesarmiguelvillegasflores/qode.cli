import assert from "node:assert/strict";
import { test } from "node:test";
import { crearLeccion, crearPregunta } from "../../src/extensiones/ayuda/leccion.ts";
import { buscarTema } from "../../src/extensiones/ayuda/temas.ts";

test("la lección lleva el tema, sus datos, el ejercicio y el idioma", () => {
    const tema = buscarTema("mcp")!;
    const en = crearLeccion(tema, "What is an MCP server?", "en");
    assert.ok(en.startsWith("The user opened qode.cli's help and wants to learn: What is an MCP server?"));
    assert.match(en, /not a coding task/);
    assert.ok(en.includes(tema.datos));
    assert.match(en, /exercise/);
    assert.match(en, /Write to the user in English\./);
    assert.match(crearLeccion(tema, "¿Qué es un servidor MCP?", "es"), /Write to the user in Spanish\./);
});

test("la pregunta libre va tal cual", () => {
    const pregunta = "¿Cómo deshago\nlo último?";
    const texto = crearPregunta(pregunta, "es");
    assert.ok(texto.startsWith(`The user opened qode.cli's help and asks: ${pregunta}\n`));
    assert.match(texto, /Spanish/);
    // Con todos los datos, para no inventar.
    assert.ok(texto.includes(buscarTema("sesiones")!.datos));
});
