import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { MINIMUM, Tracking } from "../../src/extensions/activity/tracking.ts";
import { activityOf } from "../../src/shared/activity.ts";

function prepare(t: TestContext) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const views: (string | undefined)[] = [];
    const s = new Tracking((activity) => views.push(activity));
    return { s, views, wait: (ms = MINIMUM) => t.mock.timers.tick(ms) };
}

test("each tool has its status, and the unknown is connecting", () => {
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

test("starts thinking, follows the tools and at the end nothing is left", (t) => {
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

test("an instant tool is seen for the minimum, even if it already ended", (t) => {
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

test("writing a file is already building, before running the tool", (t) => {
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

test("with several at once shows the last one still running", (t) => {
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

test("an event arriving after the end does not revive the status", (t) => {
    const { s, views, wait } = prepare(t);
    s.start();
    s.terminate();
    s.uses("1", "bash");
    wait();
    assert.deepEqual(views, ["thinking", undefined]);
});
