import assert from "node:assert/strict";
import { test } from "node:test";
import { STEPS, otherStep } from "../../src/extensions/welcome/steps.ts";
import type { Situation } from "../../src/extensions/welcome/steps.ts";

const SCRIPT = [
    { zone: "logo", always: true },
    { zone: "a" },
    { zone: "b" },
    { zone: "logo", always: true },
    { zone: "c" },
];

function situationWith(hasZone: (id: string) => boolean, hasModel = true): Situation {
    return { hasZone, hasModel };
}

function textsOf(situation: Situation) {
    const texts: string[] = [];
    for (let i = otherStep(STEPS, -1, 1, situation); i !== undefined; i = otherStep(STEPS, i, 1, situation)) {
        texts.push(STEPS[i]!.text);
    }
    return texts;
}

test("salta los pasos cuya zona no está en pantalla", () => {
    const situation = situationWith((id) => id !== "b");
    assert.equal(otherStep(SCRIPT, 1, 1, situation), 3);
    assert.equal(otherStep(SCRIPT, 3, -1, situation), 1);
    assert.equal(otherStep(SCRIPT, 4, 1, situation), undefined);
    assert.equal(otherStep(SCRIPT, 0, -1, situation), undefined);
});

test("un paso marcado con siempre se muestra aunque falte su zona", () => {
    const situation = situationWith(() => false);
    assert.equal(otherStep(SCRIPT, -1, 1, situation), 0);
    assert.equal(otherStep(SCRIPT, 0, 1, situation), 3);
});

test("con todo en pantalla explica cada parte de la interfaz", () => {
    assert.deepEqual(textsOf(situationWith(() => true)), [
        "greeting",
        "bar", "folder", "branch", "model", "reasoning", "context", "cost", "speed", "usage",
        "status", "session", "integrations", "changes", "tasks",
        "data", "commands", "stop", "help", "exit",
        "editor", "mode",
        "farewell",
    ]);
});

test("sin los paneles de la derecha, no los explica", () => {
    const ofPanel = ["status", "session", "integrations", "tasks", "changes"];
    const texts = textsOf(situationWith((id) => !ofPanel.includes(id)));
    assert.ok(ofPanel.every((id) => !texts.includes(id)));
});

test("sin pasos, los todos se cuentan desde los cambios", () => {
    const texts = textsOf(situationWith((id) => id !== "tasks"));
    assert.equal(texts[texts.indexOf("changes") + 1], "hiddenTasks");
    assert.ok(!texts.includes("tasks"));
});

test("explica lo consumido aunque no se vea todo, o sin modelo cómo verlo", () => {
    const narrowOne = textsOf(situationWith((id) => !["cost", "speed", "usage"].includes(id)));
    assert.deepEqual(narrowOne.slice(6, 10), ["context", "hiddenCost", "hiddenSpeed", "hiddenUsage"]);
    const consumption = ["reasoning", "context", "cost", "speed", "usage"];
    const noModel = textsOf(situationWith((id) => !consumption.includes(id), false));
    assert.deepEqual(noModel.slice(4, 6), ["noModel", "status"]);
});

test("sin la tarjeta a la vista, cuenta los atajos desde el chat", () => {
    const texts = textsOf(situationWith((id) => id !== "data" && !id.startsWith("shortcut:")));
    assert.deepEqual(texts.slice(-4), ["editor", "mode", "hiddenShortcuts", "farewell"]);
});

test("empieza y termina presentando el logo, debajo del resumen", () => {
    assert.deepEqual(
        [STEPS[0], STEPS.at(-1)].map((step) => [step?.zone, step?.always, step?.under]),
        [["logo", true, "summary"], ["logo", true, "summary"]],
    );
});
