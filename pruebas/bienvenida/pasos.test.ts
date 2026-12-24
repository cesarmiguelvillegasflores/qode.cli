import assert from "node:assert/strict";
import { test } from "node:test";
import { PASOS, otroPaso } from "../../src/extensiones/bienvenida/pasos.ts";
import type { Situacion } from "../../src/extensiones/bienvenida/pasos.ts";

const GUION = [
    { zona: "logo", siempre: true },
    { zona: "a" },
    { zona: "b" },
    { zona: "logo", siempre: true },
    { zona: "c" },
];

function con(hayZona: (id: string) => boolean, hayModelo = true): Situacion {
    return { hayZona, hayModelo };
}

function textosDe(situacion: Situacion) {
    const textos: string[] = [];
    for (let i = otroPaso(PASOS, -1, 1, situacion); i !== undefined; i = otroPaso(PASOS, i, 1, situacion)) {
        textos.push(PASOS[i]!.texto);
    }
    return textos;
}

test("salta los pasos cuya zona no está en pantalla", () => {
    const situacion = con((id) => id !== "b");
    assert.equal(otroPaso(GUION, 1, 1, situacion), 3);
    assert.equal(otroPaso(GUION, 3, -1, situacion), 1);
    assert.equal(otroPaso(GUION, 4, 1, situacion), undefined);
    assert.equal(otroPaso(GUION, 0, -1, situacion), undefined);
});

test("un paso marcado con siempre se muestra aunque falte su zona", () => {
    const situacion = con(() => false);
    assert.equal(otroPaso(GUION, -1, 1, situacion), 0);
    assert.equal(otroPaso(GUION, 0, 1, situacion), 3);
});

test("con todo en pantalla explica cada parte de la interfaz", () => {
    assert.deepEqual(textosDe(con(() => true)), [
        "saludo",
        "barra", "carpeta", "rama", "modelo", "contexto", "costo", "uso",
        "datos", "comandos", "parar", "ayuda", "salir",
        "editor", "pie",
        "despedida",
    ]);
});

test("explica lo consumido aunque no se vea todo, o sin modelo cómo verlo", () => {
    const estrecha = textosDe(con((id) => id !== "costo" && id !== "uso"));
    assert.deepEqual(estrecha.slice(5, 8), ["contexto", "costoOculto", "usoOculto"]);
    const consumo = ["contexto", "costo", "uso"];
    const sinModelo = textosDe(con((id) => !consumo.includes(id), false));
    assert.deepEqual(sinModelo.slice(4, 6), ["sinModelo", "datos"]);
});

test("sin la tarjeta a la vista, cuenta los atajos desde el chat", () => {
    const textos = textosDe(con((id) => id !== "datos" && !id.startsWith("atajo:")));
    assert.deepEqual(textos.slice(-4), ["editor", "atajosOcultos", "pie", "despedida"]);
});

test("empieza y termina presentando el logo, debajo del resumen", () => {
    assert.deepEqual(
        [PASOS[0], PASOS.at(-1)].map((paso) => [paso?.zona, paso?.siempre, paso?.debajoDe]),
        [["logo", true, "resumen"], ["logo", true, "resumen"]],
    );
});
