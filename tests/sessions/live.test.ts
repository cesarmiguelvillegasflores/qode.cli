import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { Doing, watchQuestions } from "../../src/extensions/sessions/presence.ts";
import { summarize } from "../../src/extensions/sessions/sessions.ts";
import { jumpArguments, tmuxOf, windowArguments } from "../../src/extensions/sessions/tmux.ts";
import { othersIn, readLive, removeLive, saveLive } from "../../src/shared/live.ts";
import type { LiveSession } from "../../src/shared/live.ts";

function folderFor(t: TestContext) {
    const folder = mkdtempSync(join(tmpdir(), "qode-live-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    return folder;
}

const session = (pid: number, more: Partial<LiveSession> = {}): LiveSession => ({
    pid,
    id: `id-${pid}`,
    folder: "/p",
    root: "/p",
    project: "/p",
    title: "t",
    state: "idle",
    startedAt: pid,
    ...more,
});

test("those open are read in the order they were opened, and what an ended one left is deleted", (t) => {
    const folder = folderFor(t);
    saveLive(folder, session(2, { state: "working", tmux: { socket: "/s", pane: "%1" } }));
    saveLive(folder, session(1));
    saveLive(folder, session(3));
    writeFileSync(join(folder, "4.json"), "{broken");

    const open = readLive(folder, (pid) => pid !== 3, 0);
    assert.deepEqual(open, [session(1), session(2, { state: "working", tmux: { socket: "/s", pane: "%1" } })]);
    assert.ok(!existsSync(join(folder, "3.json")));
    removeLive(folder, 1);
    assert.deepEqual(readdirSync(folder).sort(), ["2.json", "4.json"]);
});

test("what was written before the computer started is of a process that is gone", (t) => {
    const folder = folderFor(t);
    saveLive(folder, session(1), 1000);
    assert.deepEqual(readLive(folder, () => true, 2000), []);
    assert.deepEqual(readdirSync(folder), []);
});

test("the others of a working copy are those of other processes there", () => {
    const open = [session(process.pid), session(1), session(2, { root: "/p/.qode/worktrees/a" })];
    assert.deepEqual(othersIn("/p", open).map(({ pid }) => pid), [1]);
});

test("a session waits for the user while a question that blocks it is open, or after failing", async () => {
    const doing = new Doing();
    assert.equal(doing.state, "idle");
    doing.isRunning = true;
    assert.equal(doing.state, "working");

    let answer = () => {};
    const open = () => new Promise<string>((resolveIt) => (answer = () => resolveIt("yes")));
    const ui = { select: open, confirm: open, input: open, custom: open } as any;
    const changes: string[] = [];
    const undo = watchQuestions(ui, doing, () => changes.push(doing.state));

    for (const ask of [() => ui.select("q", [], { blockedKind: "permission" }), () => ui.custom(() => {}, { blocked: { kind: "question" } })]) {
        const reply = ask();
        assert.equal(doing.state, "waiting");
        answer();
        assert.equal(await reply, "yes");
        assert.equal(doing.state, "working");
    }
    // A menu the user opened: they are looking at it.
    const menu = ui.select("q", []);
    assert.equal(doing.state, "working");
    answer();
    await menu;
    assert.deepEqual(changes, ["waiting", "working", "waiting", "working"]);

    undo();
    assert.equal(ui.select, open);
    doing.isRunning = false;
    doing.hasFailed = true;
    assert.equal(doing.state, "waiting");
});

test("tmux shows another pane of the same server, and opens this installation in a window", () => {
    const own = tmuxOf({ TMUX: "/tmp/tmux-1/default,123,0", TMUX_PANE: "%2" })!;
    assert.deepEqual(own, { socket: "/tmp/tmux-1/default", pane: "%2" });
    assert.equal(tmuxOf({}), undefined);

    assert.deepEqual(jumpArguments(own, { socket: own.socket, pane: "%7" }), ["-S", own.socket, "switch-client", "-t", "%7"]);
    assert.equal(jumpArguments(own, { socket: "/other", pane: "%7" }), undefined);
    assert.equal(jumpArguments(undefined, own), undefined);
    assert.equal(jumpArguments(own, undefined), undefined);

    assert.deepEqual(windowArguments(own, "/p", ["node", "/q/qode.js"], { PI_CODING_AGENT_DIR: "/a" }), [
        "-S", own.socket, "new-window", "-c", "/p", "-e", "PI_CODING_AGENT_DIR=/a", "node", "/q/qode.js",
    ]);
});

test("a session open elsewhere is listed although pi has not saved it", () => {
    const current = { id: "me", path: "/me", firstMessageText: "mine" };
    const listed = summarize([], current, 10, [session(5, { title: "there", branch: "feat/a" })]);
    assert.deepEqual(listed.map(({ id, current }) => [id, current]), [["me", true], ["id-5", false]]);
    assert.equal(listed[1]!.branch, "feat/a");
});
