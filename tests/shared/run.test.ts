import assert from "node:assert/strict";
import { test } from "node:test";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { isEditor } from "../../src/shared/tui.ts";
import { execute, write } from "../../src/shared/run.ts";

function editor(text: string, onSend: (put: (t: string) => void) => unknown = () => {}) {
    const sentItems: string[] = [];
    const e = {
        actionHandlers: new Map(),
        getText: () => text,
        setText: (added: string) => void (text = added),
        onSubmit: (sent: string) => {
            sentItems.push(sent);
            return onSend(e.setText);
        },
    };
    return { e: e as unknown as EditorComponent, sentItems, text: () => text };
}

test("reconoce el editor y no otros componentes", () => {
    assert.ok(isEditor(editor("").e));
    assert.ok(!isEditor(null));
    assert.ok(!isEditor({ onSubmit() {}, render: () => [], invalidate() {} } as Component));
});

test("ejecuta el comando y repone el borrador, aunque falle", async () => {
    const ok = editor("borrador", async (put) => put(""));
    await execute(ok.e, "model");
    assert.deepEqual(ok.sentItems, ["/model"]);
    assert.equal(ok.text(), "borrador");

    const wrong = editor("borrador", async () => {
        throw new Error("fallo");
    });
    await assert.rejects(execute(wrong.e, "model"));
    assert.equal(wrong.text(), "borrador");
});

test("respeta el texto que deja el comando", async () => {
    const { e, text } = editor("borrador", (put) => put("del comando"));
    await execute(e, "tree");
    assert.equal(text(), "del comando");
});

test("escribe el comando delante del borrador", () => {
    const { e, text, sentItems } = editor("mi sesión");
    write(e, "name");
    assert.equal(text(), "/name mi sesión");
    assert.deepEqual(sentItems, []);
});
