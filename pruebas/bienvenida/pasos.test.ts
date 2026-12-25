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
        "barra", "carpeta", "rama", "modelo", "razonamiento", "contexto", "costo", "velocidad", "uso",
        "estado", "sesion", "integraciones", "cambios", "tareas",
        "datos", "comandos", "parar", "ayuda", "salir",
        "editor", "modo",
        "despedida",
    ]);
});

test("sin los paneles de la derecha, no los explica", () => {
    const delPanel = ["estado", "sesion", "integraciones", "tareas", "cambios"];
    const textos = textosDe(con((id) => !delPanel.includes(id)));
    assert.ok(delPanel.every((id) => !textos.includes(id)));
});

test("sin pasos, los todos se cuentan desde los cambios", () => {
    const textos = textosDe(con((id) => id !== "tareas"));
    assert.equal(textos[textos.indexOf("cambios") + 1], "tareasOcultas");
    assert.ok(!textos.includes("tareas"));
});

test("explica lo consumido aunque no se vea todo, o sin modelo cómo verlo", () => {
    const estrecha = textosDe(con((id) => !["costo", "velocidad", "uso"].includes(id)));
    assert.deepEqual(estrecha.slice(6, 10), ["contexto", "costoOculto", "velocidadOculta", "usoOculto"]);
    const consumo = ["razonamiento", "contexto", "costo", "velocidad", "uso"];
    const sinModelo = textosDe(con((id) => !consumo.includes(id), false));
    assert.deepEqual(sinModelo.slice(4, 6), ["sinModelo", "estado"]);
});

test("sin la tarjeta a la vista, cuenta los atajos desde el chat", () => {
    const textos = textosDe(con((id) => id !== "datos" && !id.startsWith("atajo:")));
    assert.deepEqual(textos.slice(-4), ["editor", "modo", "atajosOcultos", "despedida"]);
});

test("empieza y termina presentando el logo, debajo del resumen", () => {
    assert.deepEqual(
        [PASOS[0], PASOS.at(-1)].map((paso) => [paso?.zona, paso?.siempre, paso?.debajoDe]),
        [["logo", true, "resumen"], ["logo", true, "resumen"]],
    );
});
