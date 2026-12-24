import assert from "node:assert/strict";
import { test } from "node:test";
import { envolver } from "../../src/comun/envolver.ts";

class Base {
    nombre = "base";
    dibujar(ancho: number) {
        return `${this.nombre}${ancho}`;
    }
    opcional?: (x: number) => number;
}

test("la última capa queda por fuera y se quitan en cualquier orden", () => {
    for (const orden of [[0, 1], [1, 0]]) {
        const objeto = new Base();
        const quitar = [
            envolver(objeto, "dibujar", (siguiente) => (ancho) => `a(${siguiente(ancho - 1)})`),
            envolver(objeto, "dibujar", (siguiente) => (ancho) => `b(${siguiente(ancho - 1)})`),
        ];
        assert.equal(objeto.dibujar(9), "b(a(base7))");
        quitar[orden[0]!]!();
        quitar[orden[0]!]!();
        assert.equal(objeto.dibujar(9), orden[0] === 0 ? "b(base8)" : "a(base8)");
        quitar[orden[1]!]!();
        assert.equal(objeto.dibujar(9), "base9");
        assert.ok(!Object.hasOwn(objeto, "dibujar"));
    }
});

test("repone el método propio y admite uno que falta", () => {
    const objeto = new Base();
    const propio = () => "propio";
    objeto.dibujar = propio;
    const quitar = envolver(objeto, "dibujar", (siguiente) => (ancho) => `[${siguiente(ancho)}]`);
    assert.equal(objeto.dibujar(1), "[propio]");
    quitar();
    assert.equal(objeto.dibujar, propio);

    const quitarOpcional = envolver(objeto, "opcional", (siguiente) => (x) => siguiente(x) ?? 5);
    assert.equal(objeto.opcional!(1), 5);
    quitarOpcional();
    assert.equal(objeto.opcional, undefined);
});
