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

test("skips the steps whose zone is not on screen", () => {
    const situation = situationWith((id) => id !== "b");
    assert.equal(otherStep(SCRIPT, 1, 1, situation), 3);
    assert.equal(otherStep(SCRIPT, 3, -1, situation), 1);
    assert.equal(otherStep(SCRIPT, 4, 1, situation), undefined);
    assert.equal(otherStep(SCRIPT, 0, -1, situation), undefined);
});

test("a step marked with always is shown even if its zone is missing", () => {
    const situation = situationWith(() => false);
    assert.equal(otherStep(SCRIPT, -1, 1, situation), 0);
    assert.equal(otherStep(SCRIPT, 0, 1, situation), 3);
});

test("with everything on screen explains each part of the interface", () => {
    assert.deepEqual(textsOf(situationWith(() => true)), [
        "greeting",
        "bar", "folder", "branch", "model", "reasoning", "context", "cost", "speed", "usage",
        "status", "session", "integrations", "changes", "subagents", "tasks",
        "data", "commands", "stop", "help", "exit",
        "editor", "mode",
        "farewell",
    ]);
});

test("without the panels on the right, does not explain them", () => {
    const ofPanel = ["status", "session", "integrations", "subagents", "tasks", "changes"];
    const texts = textsOf(situationWith((id) => !ofPanel.includes(id)));
    assert.ok(ofPanel.every((id) => !texts.includes(id)));
});

test("without steps, the todos are told from the changes", () => {
    const texts = textsOf(situationWith((id) => id !== "tasks"));
    assert.equal(texts[texts.indexOf("subagents") + 1], "hiddenTasks");
    assert.ok(!texts.includes("tasks"));
});

test("without subagents yet, their panel is told from the changes", () => {
    const texts = textsOf(situationWith((id) => id !== "subagents"));
    assert.equal(texts[texts.indexOf("changes") + 1], "hiddenSubagents");
    assert.ok(!texts.includes("subagents"));
});

test("explains what was consumed even if not all is seen, or without a model how to see it", () => {
    const narrowOne = textsOf(situationWith((id) => !["cost", "speed", "usage"].includes(id)));
    assert.deepEqual(narrowOne.slice(6, 10), ["context", "hiddenCost", "hiddenSpeed", "hiddenUsage"]);
    const consumption = ["reasoning", "context", "cost", "speed", "usage"];
    const noModel = textsOf(situationWith((id) => !consumption.includes(id), false));
    assert.deepEqual(noModel.slice(4, 6), ["noModel", "status"]);
});

test("without the card in view, tells the shortcuts from the chat", () => {
    const texts = textsOf(situationWith((id) => id !== "data" && !id.startsWith("shortcut:")));
    assert.deepEqual(texts.slice(-4), ["editor", "mode", "hiddenShortcuts", "farewell"]);
});

test("starts and ends by presenting the logo, below the summary", () => {
    assert.deepEqual(
        [STEPS[0], STEPS.at(-1)].map((step) => [step?.zone, step?.always, step?.under]),
        [["logo", true, "summary"], ["logo", true, "summary"]],
    );
});
