import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { dressBorder } from "../../src/extensions/chat/border.ts";

const sgr = (code: number) => (t: string) => `\x1b[${code}m${t}\x1b[39m`;
const faint = (t: string) => `\x1b[2m${t}\x1b[22m`;
const LEVELS: Record<string, (t: string) => string> = {
    off: sgr(90),
    minimal: sgr(37),
    medium: sgr(34),
    high: sgr(31),
};
const topic = {
    getThinkingBorderColor: (level: string) => LEVELS[level],
    // The same as a level's, as can happen in a theme.
    getBashModeBorderColor: () => LEVELS.high,
};
const withTheme = (changes: object = {}) => () => ({ ...topic, ...changes }) as unknown as Theme;
const editorWith = (text = "") => {
    const editor = {
        text,
        borderColor: sgr(34),
        getText: () => editor.text,
    };
    return editor as typeof editor & EditorComponent;
};

test("the border does not change with the reasoning level, only with bash mode", () => {
    const editor = editorWith("hello");
    const undo = dressBorder(editor, withTheme());
    for (const level of ["high", "off", "medium", "high"]) {
        editor.borderColor = LEVELS[level]!;
        assert.equal(editor.borderColor("─"), faint(sgr(34)("─")), level);
    }
    editor.text = " !ls";
    assert.equal(editor.borderColor("─"), faint(sgr(31)("─")));
    // On releasing it, it has again the one pi set.
    undo();
    assert.equal(editor.borderColor("─"), sgr(31)("─"));
});

test("does not dim an already soft color nor that of qode's light theme", () => {
    const soft = editorWith();
    dressBorder(soft, withTheme({ getThinkingBorderColor: () => sgr(90) }));
    assert.equal(soft.borderColor("─"), sgr(90)("─"));
    const light = editorWith();
    dressBorder(light, withTheme({ name: "qode-theme-light" }));
    assert.equal(light.borderColor("─"), sgr(34)("─"));
});
