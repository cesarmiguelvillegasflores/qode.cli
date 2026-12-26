import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeText, escapeLine, trim } from "../../src/shared/text.ts";

test("escapes control and bidirectional characters", () => {
    assert.equal(escapeText("a\u001b[2K\u202eb"), "a\\u001b[2K\\u202eb");
    assert.equal(escapeText("ñ 日本 👍\n\tb"), "ñ 日本 👍\n\tb");
});

test("escapeLine leaves no breaks or tabs", () => {
    assert.equal(escapeLine("a\n\tb\r"), "a\\n\\tb\\u000d");
});

test("trim leaves the text in the width with \"…\" on the trimmed side", () => {
    assert.equal(trim("abcdef", 6, "end"), "abcdef");
    assert.equal(trim("abcdef", 4, "end"), "abc…");
    assert.equal(trim("abcdef", 4, "start"), "…def");
    assert.equal(trim("日本語", 4, "start"), "…語");
    assert.equal(trim("abc", 0, "end"), "");
});
