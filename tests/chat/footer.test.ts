import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { test } from "node:test";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { MODE_STATUS } from "../../src/shared/mode.ts";
import { footerLine, removeFolderFromBorder } from "../../src/extensions/chat/footer.ts";

const CWD = join(homedir(), "project");

// Another extension's editor that adds something to pi's border.
function editorWith(label: string) {
    const editor = Object.create(CustomEditor.prototype);
    editor.borderColor = (t: string) => t;
    editor.renderTopBorder = (width: number) => "─".repeat(width - label.length) + label;
    return editor as EditorComponent & { renderTopBorder(width: number, hiddenOnes: number): string };
}

test("below the chat only other extensions' statuses remain", () => {
    assert.equal(footerLine(new Map(), 40), "");
    assert.match(footerLine(new Map([["b", "two\nlines"], ["a", "one"]]), 40), /^one two lines/);
});

test("the mode goes first, even if the rest does not fit", () => {
    const statuses = new Map([["a", "one"], [MODE_STATUS, "plan"]]);
    assert.equal(footerLine(statuses, 40), "plan  one");
    assert.match(footerLine(statuses, 8), /^plan/);
});

test("removes from the border the folder, which is already in the bar, and it can be undone", () => {
    const editor = editorWith(` ~${sep}project (main) ─`);
    const undo = removeFolderFromBorder(editor, CWD);
    assert.equal(editor.renderTopBorder(40, 0), "─".repeat(40));
    undo();
    assert.match(editor.renderTopBorder(40, 0), /project/);
});

test("respects whatever else another extension puts on the border", () => {
    const editor = editorWith(" NORMAL ─");
    removeFolderFromBorder(editor, CWD);
    assert.match(editor.renderTopBorder(40, 0), /NORMAL/);
});
