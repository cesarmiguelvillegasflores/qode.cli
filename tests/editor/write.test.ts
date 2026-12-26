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
    // Si Pi le cambia el nombre, el reemplazo no serviría de nada.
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
    const status = { text: "hola", said: "" };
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

test("ctrl+g abre el editor sin dejar nada en la terminal", OPTIONS, async (t) => {
    const p = prepare(t, "nvim", 'echo " y adiós" >> "$1"');
    await p.open();
    assert.equal(p.status.text, "hola y adiós");
    assert.deepEqual(p.done, [{ preserveScreen: true }, "follow"]);
});

test("con uno de ventana dice a qué se espera, en otra pantalla", OPTIONS, async (t) => {
    const p = prepare(t, "code", "exit 0");
    await p.open();
    assert.equal(p.status.text, "hola");
    assert.match(String(p.done[1]), /^\x1b\[\?1049h.*VS Code/);
    assert.equal(p.done[2], "\x1b[?1049l");
});

test("si el editor falla, conserva el mensaje y lo dice", OPTIONS, async (t) => {
    const p = prepare(t, "nvim", 'echo otro > "$1"; exit 3');
    await p.open();
    assert.equal(p.status.text, "hola");
    assert.match(p.status.said, /vim.*\(3\)/i);
});
