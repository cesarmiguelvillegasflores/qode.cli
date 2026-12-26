import assert from "node:assert/strict";
import { test } from "node:test";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import { setKeybindings, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorComponent, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { fit, setBox } from "../../src/extensions/chat/box.ts";

// Pi does not export it.
const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

const plain = (text: string) => text;

// Pi's real editor: the box depends on how it draws its rules.
function createEditor() {
    const keys = new PiKeys();
    setKeybindings(keys);
    const tui = { terminal: { rows: 30, columns: 100 }, requestRender() {} } as unknown as TUI;
    const topic = { borderColor: (t: string) => `\x1b[34m${t}\x1b[39m`, selectList: {} };
    return new CustomEditor(tui, topic as never, keys);
}

const clean = (line: string) => line.replace(/\x1b(?:\[[\d;]*m|_[^\x07]*\x07)/g, "");

test("closes pi's editor on all four sides, without exceeding the width", () => {
    const editor = createEditor();
    setBox(editor);
    for (const text of ["", "hello", "───", "ñ字".repeat(80), "a\n".repeat(20)]) {
        editor.setText(text);
        for (let width = 20; width <= 90; width++) {
            const lines = editor.render(width);
            assert.ok(lines.every((line) => visibleWidth(line) === width), `${width}`);
            const [up, ...rest] = lines.map(clean);
            const down = rest.pop()!;
            assert.match(up!, /^╭─.*─╮$/);
            assert.match(down, /^╰─.*─╯$/);
            assert.ok(rest.length > 0 && rest.every((line) => /^│ .* │$/.test(line)));
        }
    }
    // With too much text, pi says so on the border.
    editor.setText("a\n".repeat(20));
    assert.match(clean(editor.render(60)[0]!), /↑ \d+ more/);
});

test("the border has the editor's color at every moment", () => {
    const editor = createEditor();
    setBox(editor);
    assert.ok(editor.render(40)[0]!.startsWith("\x1b[34m╭─"));
    editor.borderColor = (t) => `\x1b[31m${t}\x1b[39m`;
    assert.ok(editor.render(40)[1]!.startsWith("\x1b[31m│"));
});

test("the suggestions come out below the box", () => {
    assert.deepEqual(fit(["────", "/s  ", "────", "→ a ", "  b "], plain), [
        "╭──────╮",
        "│ /s   │",
        "╰──────╯",
        "  → a   ",
        "    b   ",
    ]);
});

test("a click puts the cursor on the clicked letter", () => {
    const editor = createEditor();
    setBox(editor);
    editor.setText("crumbs");
    const line = clean(editor.render(40)[1]!);
    editor.handleMouse!({ type: "click", button: "left", x: line.indexOf("b"), y: 1, width: 40, height: 3 } as TuiMouseEvent);
    assert.deepEqual(editor.getCursor(), { line: 0, col: 4 });
});

test("without width or with another drawing leaves it as it was, and it can be removed", () => {
    const editor = createEditor();
    const before = editor.render(40);
    const remove = setBox(editor);
    assert.match(clean(editor.render(15)[0]!), /^─{15}$/);
    remove();
    assert.deepEqual(editor.render(40), before);

    const own = { render: (width: number) => ["#".repeat(width)] } as unknown as EditorComponent;
    setBox(own);
    assert.deepEqual(own.render(30), ["#".repeat(30)]);
});
