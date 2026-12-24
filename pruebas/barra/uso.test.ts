import assert from "node:assert/strict";
import { test } from "node:test";
import { esGratis, usoDeCabeceras, usoDeOpenRouter } from "../../src/extensiones/barra/uso.ts";

test("Anthropic informa fracciones y se muestra la ventana más usada", () => {
    assert.deepEqual(
        usoDeCabeceras({
            "anthropic-ratelimit-unified-5h-utilization": "0.12",
            "anthropic-ratelimit-unified-7d-utilization": "0.3",
        }),
        { porcentaje: 30 },
    );
});

test("Codex informa porcentajes, sin importar mayúsculas", () => {
    assert.deepEqual(usoDeCabeceras({ "X-Codex-Primary-Used-Percent": "42" }), { porcentaje: 42 });
});

test("sin cabeceras de uso no hay dato", () => {
    assert.equal(usoDeCabeceras({ "content-type": "text/event-stream" }), undefined);
    assert.equal(usoDeCabeceras({ "x-codex-primary-used-percent": "" }), undefined);
    assert.equal(usoDeCabeceras({ "x-codex-primary-used-percent": "abc" }), undefined);
});

// Forma real de GET /api/v1/key de OpenRouter, recortada.
const clave = (cambios: Record<string, unknown>) => ({
    data: {
        limit: null,
        limit_remaining: null,
        usage: 1.5,
        is_free_tier: true,
        free_model_daily_requests: { used: 5, limit: 50, remaining: 45 },
        ...cambios,
    },
});

test("OpenRouter usa primero el límite de crédito de la key", () => {
    assert.deepEqual(usoDeOpenRouter(clave({ limit: 10, limit_remaining: 7.5 }), true), { porcentaje: 25 });
});

test("sin límite y con modelo gratis, cuenta las peticiones gratis del día", () => {
    assert.deepEqual(usoDeOpenRouter(clave({}), true), { porcentaje: 10 });
});

test("sin límite y con modelo de pago, muestra lo gastado por la key", () => {
    assert.deepEqual(usoDeOpenRouter(clave({}), false), { gastado: 1.5 });
});

test("una respuesta inesperada no da dato", () => {
    assert.equal(usoDeOpenRouter(null, true), undefined);
    assert.equal(usoDeOpenRouter({ error: "unauthorized" }, true), undefined);
    assert.equal(usoDeOpenRouter({ data: {} }, true), undefined);
});

test("un modelo es gratis si no cobra entrada ni salida", () => {
    assert.equal(esGratis({ cost: { input: 0, output: 0 } }), true);
    assert.equal(esGratis({ cost: { input: 0, output: 1 } }), false);
});
