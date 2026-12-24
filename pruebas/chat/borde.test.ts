import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { afinarBorde } from "../../src/extensiones/chat/borde.ts";

const gris = (t: string) => `\x1b[90m${t}\x1b[39m`;
const tema = { getThinkingBorderColor: () => gris } as unknown as Theme;

test("atenúa el color que Pi ponga, salvo los ya suaves, y se puede deshacer", () => {
    const editor = { borderColor: (t: string) => `\x1b[34m${t}\x1b[39m` } as unknown as EditorComponent;
    const deshacer = afinarBorde(editor, () => tema);
    assert.equal(editor.borderColor!("─"), "\x1b[2m\x1b[34m─\x1b[39m\x1b[22m");
    // Pi lo cambia con el nivel de pensamiento; el gris ya es suave.
    editor.borderColor = gris;
    assert.equal(editor.borderColor("─"), gris("─"));
    editor.borderColor = (t) => `\x1b[31m${t}\x1b[39m`;
    assert.equal(editor.borderColor("─"), "\x1b[2m\x1b[31m─\x1b[39m\x1b[22m");
    deshacer();
    assert.equal(editor.borderColor!("─"), "\x1b[31m─\x1b[39m");
});
