import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { farewell } from "../../src/extensions/farewell/index.ts";

function open(mode: string, { stoppedOne = true, entries = [] as object[] } = {}) {
    const handlers = new Map<string, Function>();
    let written = "";
    farewell({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        exec: async () => ({ code: 0, stdout: "test-branch\n" }),
    } as unknown as ExtensionAPI);

    const tui = {
        stopped: stoppedOne,
        children: [],
        terminal: { columns: 100, write: (data: string) => (written += data) },
    };
    const sessionManager = {
        getEntries: () => entries,
        getSessionName: () => undefined,
        getSessionFile: () => undefined,
        isPersisted: () => true,
    };
    const ctx = {
        mode,
        cwd: "/projects/qode",
        model: { id: "model-a", provider: "a", api: "a" },
        sessionManager,
        ui: {
            theme: { fg: (_color: string, text: string) => text },
            custom: (create: Function) => void create(tui, {}, {}, () => {}),
        },
    };
    return {
        emitNotice: (event: string, data: object = {}) => handlers.get(event)?.(data, ctx),
        written: () => written,
        sessionManager,
    };
}

const MESSAGE = { type: "message", message: { role: "user", content: "hello null" } };

test("on closing writes the summary and silences pi's command", async () => {
    const { emitNotice, written, sessionManager } = open("tui", { entries: [MESSAGE] });
    emitNotice("session_start");
    await emitNotice("session_shutdown", { reason: "quit" });
    for (const datum of [/Thanks for using/, /hello null/, /1 message/, /model-a/, /\/projects\/qode · test-branch/]) {
        assert.match(written(), datum);
    }
    assert.equal(sessionManager.isPersisted(), false);
});

test("without messages only says goodbye", async () => {
    const { emitNotice, written } = open("tui");
    emitNotice("session_start");
    await emitNotice("session_shutdown", { reason: "quit" });
    assert.match(written(), /Thanks for using/);
    assert.doesNotMatch(written(), /FOLDER/);
});

test("does not write on switching sessions, without a TUI or with the TUI running", async () => {
    for (const [mode, reason, stoppedOne] of [
        ["tui", "new", true],
        ["tui", "reload", true],
        ["print", "quit", true],
        ["tui", "quit", false],
    ] as const) {
        const { emitNotice, written, sessionManager } = open(mode, { stoppedOne, entries: [MESSAGE] });
        emitNotice("session_start");
        await emitNotice("session_shutdown", { reason });
        assert.equal(written(), "", `${mode} ${reason}`);
        assert.equal(sessionManager.isPersisted(), true);
    }
});
