import assert from "node:assert/strict";
import { test } from "node:test";
import { CombinedAutocompleteProvider } from "@earendil-works/pi-tui";
import { filtrarComandos, leerComandos } from "../../src/extensiones/comandos/catalogo.ts";
import type { Origen } from "../../src/extensiones/comandos/catalogo.ts";

const proveedor = new CombinedAutocompleteProvider(
    [
        { name: "quit", description: "Quit" },
        { name: "new", description: "Start a new session" },
        { name: "model", description: "Select model" },
        { name: "futuro", description: "De otra versión de Pi" },
        { name: "skill:revisar", description: "Primera\n  línea \x1b[31m" },
        { name: "mia" },
    ],
    "/",
);
const ORIGENES = new Map<string, Origen>([
    ["skill:revisar", "skill"],
    ["mia", "extension"],
]);

test("agrupa y ordena todos los comandos, en una línea y sin secuencias", async () => {
    assert.deepEqual(await leerComandos(proveedor, ORIGENES), [
        { nombre: "model", grupo: "Suggested", titulo: "Switch model", detalle: "/model", accion: "app.model.select" },
        { nombre: "new", grupo: "Suggested", titulo: "New session", detalle: "/new", accion: "app.session.new" },
        { nombre: "quit", grupo: "System", titulo: "Exit the app", detalle: "/quit", accion: "app.exit" },
        { nombre: "futuro", grupo: "Other", titulo: "/futuro", detalle: "De otra versión de Pi" },
        { nombre: "mia", grupo: "Extensions", titulo: "/mia", detalle: "" },
        { nombre: "skill:revisar", grupo: "Skills", titulo: "revisar", detalle: "Primera línea \\u001b[31m" },
    ]);
});

test("busca por título y por comando, con o sin barra", async () => {
    const comandos = await leerComandos(proveedor, ORIGENES);
    const nombres = (busqueda: string) =>
        filtrarComandos(comandos, busqueda).map(({ nombre }) => nombre);
    assert.equal(nombres("").length, 6);
    assert.equal(nombres("/model")[0], "model");
    assert.equal(nombres("exit")[0], "quit");
    assert.equal(nombres("quit")[0], "quit");
    assert.deepEqual(nombres("revisar"), ["skill:revisar"]);
    assert.deepEqual(nombres("zzz"), []);
});
