import assert from "node:assert/strict";
import { test } from "node:test";
import type { Comando } from "../../src/extensiones/comandos/catalogo.ts";
import { crearFilas, desplazar } from "../../src/extensiones/comandos/filas.ts";

const comando = (nombre: string, grupo: string): Comando => ({ nombre, grupo, titulo: nombre, detalle: "" });
const COMANDOS = [comando("a", "Uno"), comando("b", "Uno"), comando("c", "Dos"), comando("d", "Dos")];
const FILAS = crearFilas(COMANDOS, true);

test("pone el título de cada grupo y una línea entre grupos", () => {
    assert.deepEqual(
        FILAS.map((f) => (f.tipo === "comando" ? f.comando.nombre : f.tipo === "grupo" ? f.texto : "")),
        ["Uno", "a", "b", "", "Dos", "c", "d"],
    );
    assert.equal(crearFilas(COMANDOS, false).length, 4);
});

test("el comando elegido siempre está a la vista", () => {
    for (let alto = 1; alto <= 9; alto++) {
        let inicio = 0;
        for (const elegido of [0, 1, 2, 3, 0, 3, 2, 1, 0]) {
            inicio = desplazar(FILAS, elegido, inicio, alto);
            const visibles = FILAS.slice(inicio, inicio + alto);
            assert.ok(visibles.some((f) => f.tipo === "comando" && f.indice === elegido), `${alto}/${elegido}`);
        }
        // Al volver al primero se ve también el título de su grupo.
        assert.equal(inicio, alto === 1 ? 1 : 0);
    }
});

test("no falla sin resultados", () => {
    assert.equal(desplazar([], 0, 0, 5), 0);
});
