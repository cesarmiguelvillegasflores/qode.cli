import assert from "node:assert/strict";
import { test } from "node:test";
import { PASOS, otroPaso } from "../../src/extensiones/guia/pasos.ts";
import type { Paso } from "../../src/extensiones/guia/pasos.ts";

const GUION: Paso[] = [
    { zona: "logo", siempre: true, texto: "hola" },
    { zona: "a", texto: "a" },
    { zona: "b", texto: "b" },
    { texto: "sin zona" },
    { zona: "c", texto: "c" },
];

test("salta los pasos cuya zona no está en pantalla", () => {
    const hay = (id: string) => id !== "b";
    assert.equal(otroPaso(GUION, 1, 1, hay), 3);
    assert.equal(otroPaso(GUION, 3, -1, hay), 1);
    assert.equal(otroPaso(GUION, 4, 1, hay), undefined);
    assert.equal(otroPaso(GUION, 0, -1, hay), undefined);
});

test("un paso marcado con siempre se muestra aunque falte su zona", () => {
    assert.equal(otroPaso(GUION, -1, 1, () => false), 0);
    assert.equal(otroPaso(GUION, 0, 1, () => false), 3);
});

test("empieza y termina presentando el logo, debajo de los atajos", () => {
    assert.deepEqual(
        [PASOS[0], PASOS.at(-1)].map((paso) => [paso?.zona, paso?.siempre, paso?.debajoDe]),
        [["logo", true, "atajo:commands"], ["logo", true, "atajo:commands"]],
    );
    const zonas = PASOS.map(({ zona }) => zona);
    for (const id of ["qode", "carpeta", "rama", "cambio", "modelo", "editor"]) {
        assert.ok(zonas.includes(id), id);
    }
    for (const accion of ["commands", "stop", "model", "exit"]) {
        assert.ok(zonas.includes(`atajo:${accion}`), accion);
    }
});
