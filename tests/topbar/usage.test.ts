import assert from "node:assert/strict";
import { test } from "node:test";
import {
    esGratis,
    nombreDeVentana,
    usoDeAnthropic,
    usoDeCabeceras,
    usoDeCodex,
    usoDeOpenRouter,
    usoVigente,
} from "../../src/extensions/topbar/usage.ts";
import { planDe } from "../../src/extensions/topbar/plans.ts";

const AHORA = Date.UTC(2026, 11, 23, 20, 0, 0);

test("Anthropic informa la sesión de 5 horas y la semana en las cabeceras", () => {
    assert.deepEqual(
        usoDeCabeceras(
            {
                "anthropic-ratelimit-unified-5h-utilization": "0.12",
                "anthropic-ratelimit-unified-5h-reset": "1798070400",
                "anthropic-ratelimit-unified-7d-utilization": "0.3",
            },
            AHORA,
        ),
        {
            ventanas: [
                { nombre: "5h", porcentaje: 12, reinicio: 1798070400000 },
                { nombre: "7d", porcentaje: 30, reinicio: undefined },
            ],
        },
    );
});

test("Codex informa porcentajes, duración y reinicio, sin importar mayúsculas", () => {
    assert.deepEqual(
        usoDeCabeceras(
            {
                "X-Codex-Primary-Used-Percent": "42",
                "x-codex-primary-window-minutes": "300",
                "x-codex-primary-reset-after-seconds": "600",
                "x-codex-secondary-used-percent": "8",
                "x-codex-secondary-window-minutes": "10080",
            },
            AHORA,
        ),
        {
            ventanas: [
                { nombre: "5h", porcentaje: 42, reinicio: AHORA + 600_000 },
                { nombre: "7d", porcentaje: 8, reinicio: undefined },
            ],
        },
    );
});

test("sin cabeceras de uso no hay dato", () => {
    assert.equal(usoDeCabeceras({ "content-type": "text/event-stream" }, AHORA), undefined);
    assert.equal(usoDeCabeceras({ "x-codex-primary-used-percent": "" }, AHORA), undefined);
    assert.equal(usoDeCabeceras({ "x-codex-primary-used-percent": "abc" }, AHORA), undefined);
});

test("nombra cada ventana por lo que dura", () => {
    assert.deepEqual([300, 10080, 1440, 90, 45].map(nombreDeVentana), ["5h", "7d", "1d", "90m", "45m"]);
});

test("la consulta de Anthropic da porcentajes y fechas ISO", () => {
    assert.deepEqual(
        usoDeAnthropic({
            five_hour: { utilization: 37, resets_at: "2026-12-23T22:00:00Z" },
            seven_day: { utilization: 12.5, resets_at: null },
            seven_day_opus: null,
        }),
        {
            ventanas: [
                { nombre: "5h", porcentaje: 37, reinicio: Date.UTC(2026, 11, 23, 22) },
                { nombre: "7d", porcentaje: 12.5, reinicio: undefined },
            ],
        },
    );
    assert.equal(usoDeAnthropic({ error: "unauthorized" }), undefined);
});

test("la consulta de Codex da la ventana principal y la semanal", () => {
    assert.deepEqual(
        usoDeCodex(
            {
                rate_limit: {
                    primary_window: { used_percent: 20, limit_window_seconds: 18000, reset_after_seconds: 3600 },
                    secondary_window: { used_percent: 5, limit_window_seconds: 604800, reset_at: 1798070400 },
                },
            },
            AHORA,
        ),
        {
            ventanas: [
                { nombre: "5h", porcentaje: 20, reinicio: AHORA + 3_600_000 },
                { nombre: "7d", porcentaje: 5, reinicio: 1798070400000 },
            ],
        },
    );
    assert.equal(usoDeCodex({ rate_limit: null }, AHORA), undefined);
});

// Forma real de GET /api/v1/key de OpenRouter, recortada.
const clave = (cambios: Record<string, unknown>) => ({
    data: {
        limit: null,
        limit_reset: null,
        limit_remaining: null,
        usage: 1.5,
        is_free_tier: true,
        free_model_daily_requests: { used: 5, limit: 50, remaining: 45 },
        ...cambios,
    },
});
const MEDIANOCHE = Date.UTC(2026, 11, 24);

test("OpenRouter usa primero el límite de crédito de la key, con su periodo", () => {
    assert.deepEqual(usoDeOpenRouter(clave({ limit: 10, limit_remaining: 7.5 }), true, AHORA), {
        ventanas: [{ nombre: undefined, porcentaje: 25, reinicio: undefined }],
    });
    assert.deepEqual(usoDeOpenRouter(clave({ limit: 10, limit_remaining: 5, limit_reset: "daily" }), true, AHORA), {
        ventanas: [{ nombre: "1d", porcentaje: 50, reinicio: MEDIANOCHE }],
    });
});

test("sin límite y con modelo gratis, cuenta las peticiones gratis del día", () => {
    assert.deepEqual(usoDeOpenRouter(clave({}), true, AHORA), {
        ventanas: [{ nombre: "1d", porcentaje: 10, reinicio: MEDIANOCHE }],
    });
});

test("sin límite y con modelo de pago, muestra lo gastado por la key", () => {
    assert.deepEqual(usoDeOpenRouter(clave({}), false, AHORA), { gastado: 1.5 });
});

test("una respuesta inesperada no da dato", () => {
    assert.equal(usoDeOpenRouter(null, true, AHORA), undefined);
    assert.equal(usoDeOpenRouter({ error: "unauthorized" }, true, AHORA), undefined);
    assert.equal(usoDeOpenRouter({ data: {} }, true, AHORA), undefined);
});

test("un modelo es gratis si no cobra entrada ni salida", () => {
    assert.equal(esGratis({ cost: { input: 0, output: 0 } }), true);
    assert.equal(esGratis({ cost: { input: 0, output: 1 } }), false);
});

test("una ventana cuyo reinicio ya pasó vuelve a cero", () => {
    const uso = {
        ventanas: [
            { nombre: "5h", porcentaje: 80, reinicio: AHORA - 1 },
            { nombre: "7d", porcentaje: 40, reinicio: AHORA + 1 },
            { nombre: "uso", porcentaje: 10 },
        ],
    };
    assert.deepEqual(usoVigente(uso, AHORA), {
        ventanas: [
            { nombre: "5h", porcentaje: 0, reinicio: undefined },
            { nombre: "7d", porcentaje: 40, reinicio: AHORA + 1 },
            { nombre: "uso", porcentaje: 10 },
        ],
    });
    assert.deepEqual(usoVigente({ gastado: 3 }, AHORA), { gastado: 3 });
    assert.equal(usoVigente(undefined, AHORA), undefined);
});

test("el plan es el del proveedor, y en OpenRouter depende de si el modelo es gratis", () => {
    const modelo = (provider: string, coste: number) =>
        ({ provider, cost: { input: coste, output: coste } }) as Parameters<typeof planDe>[0];
    assert.equal(planDe(modelo("anthropic", 0)), "anthropic");
    assert.equal(planDe(modelo("openrouter", 1)), "openrouter");
    assert.equal(planDe(modelo("openrouter", 0)), "openrouter:gratis");
});
