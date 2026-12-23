import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosConTemas } from "../../src/extensiones/temas/argumentos.ts";
import { CARPETA_PALETAS } from "../../src/extensiones/temas/catalogo.ts";

const TEMAS = ["--theme", CARPETA_PALETAS];

test("añade los temas al final de una sesión normal", () => {
    assert.deepEqual(argumentosConTemas([]), TEMAS);
    assert.deepEqual(argumentosConTemas(["-p", "hola"]), ["-p", "hola", ...TEMAS]);
});

test("los pone antes de --", () => {
    assert.deepEqual(argumentosConTemas(["-c", "--", "x"]), ["-c", ...TEMAS, "--", "x"]);
});

test("no toca los subcomandos de Pi", () => {
    for (const argumentos of [
        ["install", "npm:algo"],
        ["config"],
        ["auth", "login"],
        ["mcp", "list"],
        ["--agent-dir", "/tmp/a", "update"],
    ]) {
        assert.deepEqual(argumentosConTemas(argumentos), argumentos);
    }
});

test("un subcomando después de -- es un mensaje", () => {
    assert.deepEqual(argumentosConTemas(["--", "list"]), [...TEMAS, "--", "list"]);
});
