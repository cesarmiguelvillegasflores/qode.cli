import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { MINIMO, Seguimiento, actividadDe } from "../../src/extensiones/actividad/seguimiento.ts";

function preparar(t: TestContext) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const vistas: (string | undefined)[] = [];
    const s = new Seguimiento((actividad) => vistas.push(actividad));
    return { s, vistas, esperar: (ms = MINIMO) => t.mock.timers.tick(ms) };
}

test("cada herramienta tiene su estado, y lo desconocido es conectar", () => {
    const casos = {
        explorando: ["read", "grep", "find", "ls"],
        construyendo: ["write", "edit"],
        ejecutando: ["bash"],
        pensando: ["present_plan", "update_todos"],
        conectando: ["mcp", "subagent", "otra"],
    };
    for (const [actividad, herramientas] of Object.entries(casos)) {
        assert.deepEqual(herramientas.map(actividadDe), herramientas.map(() => actividad));
    }
});

test("empieza pensando, sigue a las herramientas y al terminar no queda nada", (t) => {
    const { s, vistas, esperar } = preparar(t);
    s.empezar();
    esperar();
    s.usa("1", "bash");
    esperar();
    s.acaba("1");
    s.terminar();
    assert.deepEqual(vistas, ["pensando", "ejecutando", "pensando", undefined]);
    esperar();
    assert.equal(vistas.length, 4);
});

test("una herramienta instantánea se ve el mínimo, aunque ya haya acabado", (t) => {
    const { s, vistas, esperar } = preparar(t);
    s.empezar();
    s.usa("1", "read");
    s.acaba("1");
    assert.deepEqual(vistas, ["pensando"]);
    esperar();
    assert.deepEqual(vistas, ["pensando", "explorando"]);
    esperar(MINIMO - 1);
    assert.equal(vistas.length, 2);
    esperar(1);
    assert.deepEqual(vistas, ["pensando", "explorando", "pensando"]);
});

test("escribir un archivo ya es construir, antes de ejecutar la herramienta", (t) => {
    const { s, vistas, esperar } = preparar(t);
    s.empezar();
    esperar();
    s.escribe("write");
    s.escribe("write");
    esperar();
    assert.deepEqual(vistas, ["pensando", "construyendo"]);
    s.responde();
    assert.equal(vistas.at(-1), "pensando");
});

test("con varias a la vez muestra la última que sigue en marcha", (t) => {
    const { s, vistas, esperar } = preparar(t);
    s.empezar();
    esperar();
    s.usa("1", "bash");
    esperar();
    s.usa("2", "read");
    esperar();
    s.acaba("2");
    assert.deepEqual(vistas, ["pensando", "ejecutando", "explorando", "ejecutando"]);
});

test("un evento que llega después de terminar no revive el estado", (t) => {
    const { s, vistas, esperar } = preparar(t);
    s.empezar();
    s.terminar();
    s.usa("1", "bash");
    esperar();
    assert.deepEqual(vistas, ["pensando", undefined]);
});
