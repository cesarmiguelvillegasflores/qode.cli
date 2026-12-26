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

test("recognizes the editor and not other components", () => {
    assert.ok(isEditor(editor("").e));
    assert.ok(!isEditor(null));
    assert.ok(!isEditor({ onSubmit() {}, render: () => [], invalidate() {} } as Component));
});

test("runs the command and restores the draft, even if it fails", async () => {
    const ok = editor("draft", async (put) => put(""));
    await execute(ok.e, "model");
    assert.deepEqual(ok.sentItems, ["/model"]);
    assert.equal(ok.text(), "draft");

    const wrong = editor("draft", async () => {
        throw new Error("failure");
    });
    await assert.rejects(execute(wrong.e, "model"));
    assert.equal(wrong.text(), "draft");
});

test("respects the text the command leaves", async () => {
    const { e, text } = editor("draft", (put) => put("from command"));
    await execute(e, "tree");
    assert.equal(text(), "from command");
});

test("writes the command before the draft", () => {
    const { e, text, sentItems } = editor("my session");
    write(e, "name");
    assert.equal(text(), "/name my session");
    assert.deepEqual(sentItems, []);
});
