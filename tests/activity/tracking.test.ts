import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { MINIMUM, Tracking, activityOf } from "../../src/extensions/activity/tracking.ts";

function prepare(t: TestContext) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const views: (string | undefined)[] = [];
    const s = new Tracking((activity) => views.push(activity));
    return { s, views, wait: (ms = MINIMUM) => t.mock.timers.tick(ms) };
}

test("cada herramienta tiene su estado, y lo desconocido es conectar", () => {
    const cases = {
        exploring: ["read", "grep", "find", "ls"],
        building: ["write", "edit"],
        running: ["bash"],
        thinking: ["present_plan", "update_todos"],
        connecting: ["mcp", "subagent", "other"],
    };
    for (const [activity, tools] of Object.entries(cases)) {
        assert.deepEqual(tools.map(activityOf), tools.map(() => activity));
    }
});

test("empieza pensando, sigue a las herramientas y al terminar no queda nada", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    wait();
    s.uses("1", "bash");
    wait();
    s.ends("1");
    s.terminate();
    assert.deepEqual(views, ["thinking", "running", "thinking", undefined]);
    wait();
    assert.equal(views.length, 4);
});

test("una herramienta instantánea se ve el mínimo, aunque ya haya acabado", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    s.uses("1", "read");
    s.ends("1");
    assert.deepEqual(views, ["thinking"]);
    wait();
    assert.deepEqual(views, ["thinking", "exploring"]);
    wait(MINIMUM - 1);
    assert.equal(views.length, 2);
    wait(1);
    assert.deepEqual(views, ["thinking", "exploring", "thinking"]);
});

test("escribir un archivo ya es construir, antes de ejecutar la herramienta", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    wait();
    s.writes("write");
    s.writes("write");
    wait();
    assert.deepEqual(views, ["thinking", "building"]);
    s.answers();
    assert.equal(views.at(-1), "thinking");
});

test("con varias a la vez muestra la última que sigue en marcha", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    wait();
    s.uses("1", "bash");
    wait();
    s.uses("2", "read");
    wait();
    s.ends("2");
    assert.deepEqual(views, ["thinking", "running", "exploring", "running"]);
});

test("un evento que llega después de terminar no revive el estado", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    s.terminate();
    s.uses("1", "bash");
    wait();
    assert.deepEqual(views, ["thinking", undefined]);
});
