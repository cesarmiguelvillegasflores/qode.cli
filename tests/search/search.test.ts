import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { SEARCH, toActivate, RULE } from "../../src/extensions/search/tools.ts";
import { search } from "../../src/extensions/search/index.ts";

const FROM_PI = ["read", "bash", "edit", "write"];

test("activates the three with pi's selection", () => {
    assert.deepEqual(toActivate(FROM_PI, undefined), SEARCH);
    assert.deepEqual(toActivate([...FROM_PI, "grep"], undefined), ["find", "ls"]);
    assert.deepEqual(toActivate([...FROM_PI, ...SEARCH], undefined), []);
});

test("a setting that only adds or removes others does not affect them", () => {
    assert.deepEqual(toActivate([...FROM_PI, "codemode"], ["+codemode"]), SEARCH);
});

test("respects those the setting removes, and counts the last entry", () => {
    assert.deepEqual(toActivate(FROM_PI, ["-grep"]), ["find", "ls"]);
    assert.deepEqual(toActivate(FROM_PI, ["-grep", "+grep"]), SEARCH);
    assert.deepEqual(toActivate(FROM_PI, ["+grep", "-grep"]), ["find", "ls"]);
});

test("respects a complete list and the lack of pi's tools", () => {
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

test("activates them on starting a session, keeping the others, and not on /reload", () => {
    const { subscribers, placedOnes } = open([...FROM_PI, "mia"]);
    subscribers.get("session_start")!({ reason: "reload" });
    assert.deepEqual(placedOnes, []);
    subscribers.get("session_start")!({ reason: "startup" });
    assert.deepEqual(placedOnes, [[...FROM_PI, "mia", ...SEARCH]]);
});

test("does not touch the tools if there is nothing to activate", () => {
    const { subscribers, placedOnes } = open(FROM_PI, FROM_PI);
    subscribers.get("session_start")!({ reason: "startup" });
    assert.deepEqual(placedOnes, []);
});

test("the rule only goes to the prompt if the three and bash are there", () => {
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
