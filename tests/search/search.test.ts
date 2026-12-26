import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { SEARCH, toActivate, RULE } from "../../src/extensions/search/tools.ts";
import { search } from "../../src/extensions/search/index.ts";

const FROM_PI = ["read", "bash", "edit", "write"];

test("activa las tres con la selección de Pi", () => {
    assert.deepEqual(toActivate(FROM_PI, undefined), SEARCH);
    assert.deepEqual(toActivate([...FROM_PI, "grep"], undefined), ["find", "ls"]);
    assert.deepEqual(toActivate([...FROM_PI, ...SEARCH], undefined), []);
});

test("un ajuste que solo añade o quita otras no las afecta", () => {
    assert.deepEqual(toActivate([...FROM_PI, "codemode"], ["+codemode"]), SEARCH);
});

test("respeta las que quita el ajuste, y cuenta la última entrada", () => {
    assert.deepEqual(toActivate(FROM_PI, ["-grep"]), ["find", "ls"]);
    assert.deepEqual(toActivate(FROM_PI, ["-grep", "+grep"]), SEARCH);
    assert.deepEqual(toActivate(FROM_PI, ["+grep", "-grep"]), ["find", "ls"]);
});

test("respeta una lista completa y la falta de herramientas de Pi", () => {
    assert.deepEqual(toActivate(FROM_PI, FROM_PI), []);
    assert.deepEqual(toActivate(FROM_PI, [...FROM_PI, "+ls"]), []);
    assert.deepEqual(toActivate([], undefined), []);
    assert.deepEqual(toActivate(["mia"], []), []);
});

function open(activeOnes: string[], defaultTools?: string[]) {
    const subscribers = new Map<string, Function>();
    const placedOnes: string[][] = [];
    search({
        on: (event: string, fn: Function) => subscribers.set(event, fn),
        getActiveTools: () => activeOnes,
        getSettings: () => ({ defaultTools }),
        setActiveTools: (names: string[]) => placedOnes.push(names),
    } as unknown as ExtensionAPI);
    return { subscribers, placedOnes };
}

test("las activa al empezar una sesión, conservando las demás, y no en /reload", () => {
    const { subscribers, placedOnes } = open([...FROM_PI, "mia"]);
    subscribers.get("session_start")!({ reason: "reload" });
    assert.deepEqual(placedOnes, []);
    subscribers.get("session_start")!({ reason: "startup" });
    assert.deepEqual(placedOnes, [[...FROM_PI, "mia", ...SEARCH]]);
});

test("no toca las herramientas si no hay nada que activar", () => {
    const { subscribers, placedOnes } = open(FROM_PI, FROM_PI);
    subscribers.get("session_start")!({ reason: "startup" });
    assert.deepEqual(placedOnes, []);
});

test("la regla solo va al prompt si están las tres y bash", () => {
    const { subscribers } = open([]);
    const rules = (selectedTools: string[]) => {
        const promptGuidelines: string[] = [];
        subscribers.get("before_agent_start")!({
            systemPromptOptions: { selectedTools, promptGuidelines },
        });
        return promptGuidelines;
    };
    assert.deepEqual(rules([...FROM_PI, ...SEARCH]), [RULE]);
    assert.deepEqual(rules(FROM_PI), []);
    assert.deepEqual(rules(["read", ...SEARCH]), []);
});
