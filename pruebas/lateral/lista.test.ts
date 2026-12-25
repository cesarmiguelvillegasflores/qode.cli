import assert from "node:assert/strict";
import { test } from "node:test";
import { mover, vigente } from "../../src/extensiones/lateral/lista.ts";

test("moverse no se sale de la lista, y si la elegida desaparece vuelve a la primera", () => {
    const opcion = (id: string) => ({ id, linea: id });
    const lista = { medio: [opcion("a"), opcion("b")], abajo: [opcion("todos")] };
    assert.equal(mover(lista, "a", -1), "a");
    assert.equal(mover(lista, "a", 1), "b");
    assert.equal(mover(lista, "b", Infinity), "todos");
    assert.equal(vigente(lista, "borrada"), "a");
});
