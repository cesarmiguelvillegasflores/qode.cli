import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { test } from "node:test";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { MODE_STATUS } from "../../src/shared/mode.ts";
import { footerLine, removeFolderFromBorder } from "../../src/extensions/chat/footer.ts";

const CWD = join(homedir(), "proyecto");

// Un editor de otra extensión que añade algo al borde de Pi.
function editorWith(label: string) {
    const editor = Object.create(CustomEditor.prototype);
    editor.borderColor = (t: string) => t;
    editor.renderTopBorder = (width: number) => "─".repeat(width - label.length) + label;
    return editor as EditorComponent & { renderTopBorder(width: number, hiddenOnes: number): string };
}

test("bajo el chat solo quedan los estados de otras extensiones", () => {
    assert.equal(footerLine(new Map(), 40), "");
    assert.match(footerLine(new Map([["b", "dos\nlíneas"], ["a", "uno"]]), 40), /^uno dos líneas/);
});

test("el modo va lo primero, aunque no quepa lo demás", () => {
    const statuses = new Map([["a", "uno"], [MODE_STATUS, "plan"]]);
    assert.equal(footerLine(statuses, 40), "plan  uno");
    assert.match(footerLine(statuses, 8), /^plan/);
});

test("quita del borde la carpeta, que ya está en la barra, y se puede deshacer", () => {
    const editor = editorWith(` ~${sep}proyecto (main) ─`);
    const undo = removeFolderFromBorder(editor, CWD);
    assert.equal(editor.renderTopBorder(40, 0), "─".repeat(40));
    undo();
    assert.match(editor.renderTopBorder(40, 0), /proyecto/);
});

test("respeta lo demás que otra extensión ponga en el borde", () => {
    const editor = editorWith(" NORMAL ─");
    removeFolderFromBorder(editor, CWD);
    assert.match(editor.renderTopBorder(40, 0), /NORMAL/);
});
