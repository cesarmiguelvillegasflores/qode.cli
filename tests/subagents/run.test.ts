import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_REPORT, inParallel, newRun, runTask } from "../../src/extensions/subagents/run.ts";
import type { Child, Reply } from "../../src/extensions/subagents/run.ts";

const usage = { input: 10, output: 5, cacheRead: 3, cacheWrite: 2, cost: { total: 0.5 } };
const reply = (stopReason: string, errorMessage?: string) => ({
    type: "message_end",
    message: { role: "assistant", provider: "p", model: "m", usage, stopReason, errorMessage },
});

// A subagent that, when asked, emits the events and ends with the text.
function child(events: object[], text: string | undefined, during = async () => {}) {
    let listener: Function = () => {};
    const done = { disposed: false, aborted: false };
    const session: Child = {
        subscribe: (fn) => ((listener = fn), () => {}),
        async prompt() {
            events.forEach((event) => listener(event));
            await during();
        },
        abort: async () => (done.aborted = true),
        dispose: () => (done.disposed = true),
        getLastAssistantText: () => text,
    };
    return { session, done };
}

function watch(signal?: AbortSignal) {
    const replies: Reply[] = [];
    return { replies, signal, now: () => 7, onChange: () => {}, onUsage: (r: Reply) => replies.push(r) };
}

test("follows what it does and what it spends, and returns its report", async () => {
    const { session, done } = child(
        [{ type: "tool_execution_start", toolName: "bash", args: { command: "git log" } }, reply("stop")],
        "The answer",
    );
    const run = newRun("explorer", 1, "t");
    const w = watch();
    assert.equal(await runTask(async () => session, run, "task", w), "The answer");
    assert.deepEqual(
        [run.status, run.activity, run.toolCalls, run.tokens, run.cost, run.startedAt, run.endedAt],
        ["done", "bash git log", 1, 20, 0.5, 7, 7],
    );
    assert.deepEqual(w.replies, [{ provider: "p", model: "m", usage }]);
    assert.ok(done.disposed);
});

test("a failure of the model or on creating it is told, without throwing", async () => {
    const failed = newRun("explorer", 1, "t");
    const report = await runTask(async () => child([reply("error", "quota")], undefined).session, failed, "x", watch());
    assert.equal(failed.status, "failed");
    assert.match(report, /It failed: quota/);

    const broken = newRun("explorer", 2, "t");
    const create = async (): Promise<Child> => {
        throw new Error("no model");
    };
    assert.match(await runTask(create, broken, "x", watch()), /no model/);

    // A retry that goes well clears the error.
    const retried = newRun("explorer", 3, "t");
    await runTask(async () => child([reply("error", "overloaded"), reply("stop")], "ok").session, retried, "x", watch());
    assert.equal(retried.status, "done");
});

test("stopping aborts it, and one not yet started is not created", async () => {
    const controller = new AbortController();
    const { session, done } = child([], "half", async () => controller.abort());
    const run = newRun("explorer", 1, "t");
    assert.match(await runTask(async () => session, run, "x", watch(controller.signal)), /stopped it[^]*half/);
    assert.ok(done.aborted && done.disposed);
    assert.equal(run.status, "stopped");

    const late = newRun("explorer", 2, "t");
    const never = async (): Promise<Child> => assert.fail("created");
    await runTask(never, late, "x", watch(controller.signal));
    assert.equal(late.status, "stopped");
});

test("a long report is cut", async () => {
    const report = await runTask(
        async () => child([], "a".repeat(MAX_REPORT + 1)).session,
        newRun("explorer", 1, "t"),
        "x",
        watch(),
    );
    assert.ok(report.endsWith("[The report was cut here.]") && report.length < MAX_REPORT + 40);
});

test("runs at most the limit at once and keeps the order", async () => {
    let running = 0;
    let most = 0;
    const results = await inParallel(
        2,
        [3, 1, 2, 1].map((ms, i) => async () => {
            most = Math.max(most, ++running);
            await new Promise((done) => setTimeout(done, ms * 5));
            running--;
            return i;
        }),
    );
    assert.deepEqual([results, most], [[0, 1, 2, 3], 2]);
});

test("one that fails without editing is done again with the backup model", async () => {
    const failing = child([reply("error", "quota")], undefined);
    const working = child([reply("stop")], "Done");
    const run = newRun("explorer", 1, "t");
    const report = await runTask(async () => failing.session, run, "task", watch(), async () => working.session);
    assert.deepEqual([report, run.status, run.tokens], ["Done", "done", 40]);
    assert.ok(failing.done.disposed && working.done.disposed);
});

test("but not after it has edited, or if it goes well", async () => {
    const edit = [
        { type: "tool_execution_start", toolCallId: "1", toolName: "edit", args: { path: "a.ts" } },
        { type: "tool_execution_end", toolCallId: "1" },
        reply("error", "quota"),
    ];
    const never = async (): Promise<Child> => assert.fail("the backup was used");
    const failed = newRun("writer", 1, "t");
    assert.match(await runTask(async () => child(edit, undefined).session, failed, "task", watch(), never), /quota/);
    const done = newRun("explorer", 2, "t");
    assert.equal(await runTask(async () => child([], "ok").session, done, "task", watch(), never), "ok");
});
