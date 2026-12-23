import assert from "node:assert/strict";
import { test } from "node:test";
import { CombinedAutocompleteProvider } from "@earendil-works/pi-tui";
import { filtrarComandos, leerComandos } from "../../src/extensiones/comandos/catalogo.ts";

const proveedor = new CombinedAutocompleteProvider(
    [
        { name: "model", description: "Select model" },
        { name: "scoped-models", description: "Enable/disable models for Ctrl+P cycling" },
        { name: "skill:revisar", description: "Primera\n  línea \x1b[31m" },
        { name: "sola" },
    ],
    "/",
);

test("lee todos los comandos del autocompletado, en una línea y sin secuencias", async () => {
    assert.deepEqual(await leerComandos(proveedor), [
        { nombre: "model", descripcion: "Select model" },
        { nombre: "scoped-models", descripcion: "Enable/disable models for cycling" },
        { nombre: "skill:revisar", descripcion: "Primera línea \\u001b[31m" },
        { nombre: "sola", descripcion: "" },
    ]);
});

test("filtra por nombre, con o sin barra y prefijo de skill", async () => {
    const comandos = await leerComandos(proveedor);
    const nombres = (busqueda: string) =>
        filtrarComandos(comandos, busqueda).map(({ nombre }) => nombre);
    assert.equal(nombres("").length, 4);
    assert.equal(nombres("/model")[0], "model");
    assert.deepEqual(nombres("revisar"), ["skill:revisar"]);
    assert.deepEqual(nombres("skill:rev"), ["skill:revisar"]);
    assert.deepEqual(nombres("zzz"), []);
});
