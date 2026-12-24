import assert from "node:assert/strict";
import { test } from "node:test";
import { crearVelocimetro } from "../../src/extensiones/barra/velocidad.ts";

function preparar() {
    let ahora = 0;
    const v = crearVelocimetro(() => ahora);
    return {
        v,
        responder(ms: number, output: number, stopReason = "stop") {
            v.empezar();
            ahora += 5000; // Lo que tarda en empezar no cuenta.
            v.escribir();
            ahora += ms;
            v.escribir();
            v.terminar({ stopReason, usage: { output } });
        },
    };
}

test("mide desde que el modelo empieza a escribir", () => {
    const { v, responder } = preparar();
    assert.equal(v.velocidad, null);
    responder(2000, 100);
    assert.equal(v.velocidad, 50);
});

test("una respuesta cortada, con error, vacía o de golpe deja la anterior", () => {
    const { v, responder } = preparar();
    responder(2000, 100);
    responder(2000, 10, "aborted");
    responder(2000, 10, "error");
    responder(2000, 0);
    responder(100, 500);
    assert.equal(v.velocidad, 50);
    v.olvidar();
    assert.equal(v.velocidad, null);
});
