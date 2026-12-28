import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { MIN_ROWS, drawColumn } from "../../src/extensions/sidebar/column.ts";
import type { Content } from "../../src/extensions/sidebar/column.ts";
import { drawSessions } from "../../src/extensions/sidebar/sessions.ts";
import type { Sessions } from "../../src/extensions/sidebar/sessions.ts";

const theme = { fg: (color: string, text: string) => `<${color}>${text}</>`, bg: (_c: string, text: string) => text, bold: (text: string) => text, strikethrough: (text: string) => text } as any;
const plain = { ...theme, fg: (_c: string, text: string) => text };

const open = (pid: number, state: Sessions[number]["state"], current = false): Sessions[number] => ({
    pid,
    id: `${pid}`,
    folder: "/p",
    root: "/p",
    project: "/p",
    branch: `feat/t${pid}`,
    title: "Add a cart",
    state,
    startedAt: pid,
    current,
});

test("each session has its circle, and the agents' screen its key", () => {
    const { lines, targets } = drawSessions([open(1, "idle", true), open(2, "working"), open(3, "waiting")], 6, theme);
    assert.match(lines[0]!, /<dim>○<\/> <text>feat\/t1 · Add a cart<\/>.*<dim>this one/);
    assert.match(lines[1]!, /<accent>●/);
    assert.match(lines[2]!, /<warning>●.*needs you/);
    assert.match(stripTerminalSequences(lines[3]!), /Agents and subagents.*alt\+w/);
    assert.deepEqual(targets, [{ pid: 1 }, { pid: 2 }, { pid: 3 }, "agents"]);
});

test("if they do not all fit, those that want the user stay", () => {
    const sessions = [open(1, "idle"), open(2, "idle"), open(3, "waiting")];
    const { lines, targets } = drawSessions(sessions, 2, plain);
    assert.match(lines[0]!, /feat\/t3/);
    assert.match(lines[1]!, /2 more/);
    assert.deepEqual(targets, [{ pid: 3 }, undefined]);
});

const content = (sessions: Sessions): Content => ({
    status: { profile: { name: "none", source: "none" }, project: "p", folder: "~/p", branch: "dev", model: "m", level: "high", mode: "auto", session: "s", mcp: [], plugins: [] },
    tasks: [{ title: "one", status: "in_progress" }],
    processes: [],
    files: [],
    sessions,
});

test("the panel is there only with another session, under STATS", () => {
    const ids = (sessions: Sessions, height: number) => drawColumn(content(sessions), height, plain, (text) => text).zones.map(({ id }) => id);
    assert.ok(!ids([open(1, "idle", true)], 40).includes("sessions"));
    const both = ids([open(1, "idle", true), open(2, "working")], 40).filter((id) => ["status", "sessions", "tasks"].includes(id));
    assert.deepEqual(both, ["status", "sessions", "tasks"]);
});

test("in the smallest terminal it gives its place to the tasks", () => {
    const { lines, zones } = drawColumn(content([open(1, "idle", true), open(2, "working")]), MIN_ROWS - 2, plain, (text) => text);
    assert.ok(zones.some(({ id }) => id === "tasks"));
    assert.ok(lines.length <= MIN_ROWS - 2);
    for (const line of lines) {
        assert.equal(visibleWidth(line), 52);
    }
});
