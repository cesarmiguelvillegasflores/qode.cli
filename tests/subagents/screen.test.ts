import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { countRecords, loadRecords, saveRecord } from "../../src/extensions/subagents/records.ts";
import { newRun } from "../../src/extensions/subagents/run.ts";
import { Store } from "../../src/extensions/subagents/store.ts";
import { View } from "../../src/extensions/subagents/view.ts";
import type { SessionRow, ViewOptions } from "../../src/extensions/subagents/view.ts";
import { textArt } from "../../src/shared/null/icon.ts";
import type { Run } from "../../src/shared/subagents.ts";

function temporary(t: { after(fn: () => void): void }) {
    const folder = mkdtempSync(join(tmpdir(), "qode-agents-"));
    t.after(() => rmSync(folder, { recursive: true }));
    return folder;
}

test("runs are kept, numbered on from before, and those of an ended process are stopped", (t) => {
    const folder = temporary(t);
    const announced: Run[][] = [];
    const store = new Store((runs) => announced.push(runs));
    store.open(folder);
    const run = store.add("explorer", "one", "do it", 100);
    run.status = "running";
    store.changed(run);
    run.status = "done";
    store.finish(run, "the report");
    assert.equal(countRecords(folder), 1);
    assert.equal(loadRecords(folder)[0]!.report, "the report");
    assert.equal(announced.at(-1)![0]!.status, "done");

    store.open(folder);
    assert.equal(store.add("explorer", "two", "again", 200).number, 2);

    const other = newRun("explorer", 9, "elsewhere", "x");
    other.status = "running";
    saveRecord(folder, { run: other, task: "", pid: 12345 });
    const statusOf = (alive: boolean) => loadRecords(folder, () => alive).find((r) => r.run.id === "x")!.run.status;
    assert.deepEqual([statusOf(true), statusOf(false)], ["running", "stopped"]);
    assert.deepEqual(loadRecords(join(folder, "none")), []);
});

test("a finished run's conversation leaves memory once it is on disk", (t) => {
    const folder = temporary(t);
    const store = new Store(() => {});
    store.open(folder);
    const start = (title: string, file: string | undefined) => {
        const run = store.add("explorer", title, "do it", 100);
        store.attach(run, { file, messages: () => [{ role: "user", content: title }] } as never);
        assert.equal(store.messages(run.id)?.length, 1);
        run.status = "done";
        store.finish(run, "the report");
        return run;
    };
    const file = join(folder, "kept.jsonl");
    writeFileSync(file, "");
    const kept = start("kept", file);
    assert.equal(store.messages(kept.id), undefined);
    assert.equal(store.record(kept.id)?.file, file);

    // Without its file, memory is the only place it is in.
    for (const missing of [join(folder, "missing.jsonl"), undefined]) {
        assert.equal(store.messages(start("lost", missing).id)?.length, 1);
    }
});

const session = (id: string, count = 0): SessionRow => ({ id, path: `/s/${id}`, project: id, title: "title", count });

function open(more: Partial<ViewOptions> = {}) {
    const theme = { name: "t", fg: (_c: string, text: string) => text, bold: (text: string) => text };
    const done = { closed: 0, opened: "" };
    const first = { ...newRun("explorer", 1, "first", "a"), status: "done" as const };
    const second = { ...newRun("explorer", 2, "second", "b"), status: "done" as const };
    const view = new View({
        current: session("here", 2),
        sessions: async () => [{ ...session("there"), title: "other" }],
        runs: (s) => (s.id === "here" ? [first, second] : []),
        messages: (_s, run) =>
            run
                ? [{ role: "assistant", content: [{ type: "text", text: `report of ${run.title}` }] } as never]
                : [{ role: "user", content: "the question" } as never],
        report: () => undefined,
        theme: theme as never,
        art: textArt({}),
        now: () => 0,
        terminalRows: () => 24,
        border: (text) => text,
        redraw: () => {},
        close: () => done.closed++,
        open: (s) => (done.opened = s.path),
        ...more,
    });
    const screen = (width = 120) => {
        const lines = view.render(width).map(stripTerminalSequences);
        assert.equal(lines.length, 24);
        assert.ok(lines.every((line) => visibleWidth(line) === width), `width ${width}`);
        return lines.join("\n");
    };
    return { view, screen, done };
}

test("the screen shows the session's agents and what the chosen one does, at any width", (t) => {
    const { view, screen, done } = open();
    t.after(() => view.dispose());
    assert.match(screen(), /this session · 0 active · 2 finished[^]*Your agent[^]*Explorer 1[^]*▸[^\n]*Explorer 2/);
    assert.match(screen(), /report of second/);
    view.handleInput("k");
    assert.match(screen(), /report of first/);
    view.handleInput("k");
    assert.match(screen(), /the question/);
    assert.doesNotMatch(screen(60), /Explorer 1/);
    screen(72);
    view.handleInput("q");
    assert.equal(done.closed, 1);
});

test("with all the project's sessions, another one unfolds and can be opened", async (t) => {
    const { view, screen, done } = open();
    t.after(() => view.dispose());
    screen();
    view.handleInput("a");
    await new Promise((resolve) => setImmediate(resolve));
    assert.match(screen(), /project sessions[^]*▾ title 2 subagents[^]*Your agent[^]*▸ other/);
    // The current one is already open.
    view.handleInput("o");
    assert.equal(done.opened, "");
    for (let i = 0; i < 5; i++) {
        view.handleInput("j");
        screen();
    }
    view.handleInput("o");
    assert.deepEqual(done, { closed: 1, opened: "/s/there" });
});

test("each one says which model works and how much it thinks, and so does the main agent", (t) => {
    const run = { ...newRun("explorer", 1, "first", "a"), status: "done" as const, model: "haiku", thinking: "low" };
    const { view, screen } = open({ runs: () => [run], main: () => ({ model: "opus", thinking: "high" }) });
    t.after(() => view.dispose());
    // In the list and above its conversation, also when narrow.
    assert.match(screen(), /haiku · low[^]*/);
    assert.match(screen(), /Model: haiku · Thinking: low/);
    assert.match(screen(60), /Model: haiku · Thinking: low/);
    view.handleInput("k");
    assert.match(screen(), /Model: opus · Thinking: high/);
});
