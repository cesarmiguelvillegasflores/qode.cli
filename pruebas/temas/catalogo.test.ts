import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import {
    CARPETA_PALETAS,
    TEMAS,
    ordenarTemas,
    tituloDe,
} from "../../src/extensiones/temas/catalogo.ts";

test("el catálogo tiene exactamente los temas de paletas/", () => {
    const archivos = readdirSync(CARPETA_PALETAS)
        .filter((a) => a.endsWith(".json"))
        .map((a) => a.slice(0, -".json".length))
        .sort();
    assert.deepEqual(TEMAS.map(({ nombre }) => nombre).sort(), archivos);
});

test("ordena system primero, luego los de qode y al final el resto", () => {
    assert.deepEqual(
        ordenarTemas(["mio", "light", "nord", "dark", "system", "catppuccin-mocha", "qode-theme-light", "qode-theme-dark"]),
        ["system", "qode-theme-dark", "qode-theme-light", "catppuccin-mocha", "nord", "dark", "light", "mio"],
    );
});

test("omite los temas que Pi no tiene cargados", () => {
    assert.deepEqual(ordenarTemas(["dracula"]), ["dracula"]);
});

test("da un título a cada tema", () => {
    assert.equal(tituloDe("catppuccin-frappe"), "Catppuccin Frappé");
    assert.equal(tituloDe("system"), "System (terminal colors)");
    assert.equal(tituloDe("mio"), "mio");
});
