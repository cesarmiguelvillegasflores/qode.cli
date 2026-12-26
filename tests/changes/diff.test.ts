import assert from "node:assert/strict";
import { test } from "node:test";
import { readLines, split } from "../../src/extensions/changes/diff.ts";

test("numbers each side and recognizes each line", () => {
    const lines = readLines([
        "@@ -3,3 +3,3 @@ function f()",
        " a",
        "-b",
        "+c",
        " d",
        "@@ -20 +20,2 @@",
        "+--- not a header",
        "\\ No newline at end of file",
    ]);
    assert.deepEqual(lines.map(({ kind, num, text }) => [kind, num, text]), [
        ["chunk", undefined, "function f()"],
        ["equal", 3, "a"],
        ["less", 4, "b"],
        ["more", 4, "c"],
        ["equal", 5, "d"],
        ["chunk", undefined, ""],
        ["more", 20, "--- not a header"],
        ["notice", undefined, " No newline at end of file"],
    ]);
});

test("removes the Windows line ending and no other splits the line", () => {
    assert.equal(readLines(["+\ta\rb\r"])[0]!.text, "\ta␍b");
});

test("splits long lines without losing anything or going past", () => {
    assert.deepEqual(split("abcdef", 4), ["abcd", "ef"]);
    assert.deepEqual(split("日本語", 5), ["日本", "語"]);
    assert.deepEqual(split("", 5), [""]);
    // A character wider than the room is not left unfinished.
    assert.deepEqual(split("日本", 1), ["日", "本"]);
});
