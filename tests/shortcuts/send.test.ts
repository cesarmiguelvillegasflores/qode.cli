import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { handleCommand } from "../../src/extensions/shortcuts/send.ts";

function prepare() {
    const sentItems: string[] = [];
    let handled = 0;
    const fromPi = (text: string) => void sentItems.push(text);
    const create = () => ({ onSubmit: fromPi, setText() {} }) as unknown as EditorComponent;
    const sending = handleCommand("/hotkeys", () => handled++);
    return { sentItems, handled: () => handled, fromPi, create, sending };
}

test("handles the command and lets the rest through", () => {
    const t = prepare();
    const editor = t.create();
    t.sending.watch(editor);
    t.sending.watch(editor);
    editor.onSubmit!(" /hotkeys ");
    editor.onSubmit!("/hotkeys of Pi");
    editor.onSubmit!("hello");
    assert.equal(t.handled(), 1);
    assert.deepEqual(t.sentItems, ["/hotkeys of Pi", "hello"]);
});

test("on undoing, each editor gets back pi's sending, the copied one too", () => {
    const t = prepare();
    const editor = t.create();
    t.sending.watch(editor);
    const other = t.create();
    other.onSubmit = editor.onSubmit!;
    t.sending.watch(other);
    t.sending.undo();
    assert.equal(editor.onSubmit, t.fromPi);
    assert.equal(other.onSubmit, t.fromPi);
});

test("handles it again if pi changes the sending", () => {
    const t = prepare();
    const editor = t.create();
    t.sending.watch(editor);
    editor.onSubmit = t.fromPi;
    t.sending.watch(editor);
    editor.onSubmit!("/hotkeys");
    assert.equal(t.handled(), 1);
});
