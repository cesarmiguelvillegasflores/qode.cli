import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { ExtensionEditorComponent, InteractiveMode } from "@earendil-works/pi-coding-agent";
import { writeWithoutFlush } from "../../src/extensions/editor/write.ts";

const OPTIONS = { skip: process.platform === "win32" };

function prepare(t: TestContext, name: string, script: string) {
    // If pi renames it, the replacement would be no use.
    for (const { prototype } of [InteractiveMode, ExtensionEditorComponent]) {
        assert.equal(typeof (prototype as any).handleOpenExternalEditor, "function");
    }
    writeWithoutFlush();
    const dir = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const program = join(dir, name);
    writeFileSync(program, `#!/bin/sh\n${script}\n`);
    chmodSync(program, 0o755);
    const done: unknown[] = [];
    const status = { text: "hello", said: "" };
    const chat = {
        ui: {
            mode: "fullscreen",
            stop: (options: unknown) => done.push(options),
            start: () => done.push("follow"),
            requestRender() {},
            terminal: { write: (text: string) => done.push(text) },
        },
        editor: { getText: () => status.text, setText: (text: string) => (status.text = text) },
        settingsManager: { getExternalEditorCommand: () => program },
        showStatus: (text: string) => (status.said = text),
    };
    return { done, status, open: () => (InteractiveMode.prototype as any).handleOpenExternalEditor.call(chat) };
}

test("ctrl+g opens the editor without leaving anything in the terminal", OPTIONS, async (t) => {
    const p = prepare(t, "nvim", 'echo " and bye" >> "$1"');
    await p.open();
    assert.equal(p.status.text, "hello and bye");
    assert.deepEqual(p.done, [{ preserveScreen: true }, "follow"]);
});

test("with a windowed one says what is being waited for, on another screen", OPTIONS, async (t) => {
    const p = prepare(t, "code", "exit 0");
    await p.open();
    assert.equal(p.status.text, "hello");
    assert.match(String(p.done[1]), /^\x1b\[\?1049h.*VS Code/);
    assert.equal(p.done[2], "\x1b[?1049l");
});

test("if the editor fails, keeps the message and says so", OPTIONS, async (t) => {
    const p = prepare(t, "nvim", 'echo other > "$1"; exit 3');
    await p.open();
    assert.equal(p.status.text, "hello");
    assert.match(p.status.said, /vim.*\(3\)/i);
});
