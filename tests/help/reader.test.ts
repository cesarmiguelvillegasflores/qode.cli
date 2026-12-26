import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { MarkdownTheme } from "@earendil-works/pi-tui";
import { Reader } from "../../src/extensions/help/reader.ts";
import { GUIDES, guidePath, guideText } from "../../src/shared/guides.ts";
import type { GuideId } from "../../src/shared/guides.ts";

const theme = { fg: (_c: string, t: string) => t, bold: (t: string) => t } as unknown as Theme;
const same = (text: string) => text;
const markdown = Object.fromEntries(
    ["heading", "link", "linkUrl", "code", "codeBlock", "codeBlockBorder", "quote", "quoteBorder", "hr", "listBullet", "bold", "italic", "strikethrough", "underline"].map((name) => [name, same]),
) as unknown as MarkdownTheme;

function read(text: string, rows = 24) {
    let closed = false;
    const reader = new Reader({
        title: "Title",
        note: "Read only.",
        help: "esc back",
        text,
        theme,
        markdown,
        terminalRows: () => rows,
        redraw: () => {},
        close: () => (closed = true),
    });
    const screen = (width = 60) => reader.render(width).join("\n").replace(/\x1b\[[0-9;]*m|\x1b\][^\x07]*\x07|\x1b_[^\x07]*\x07/g, "");
    return { reader, screen, closed: () => closed };
}

const LONG = Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1}.`).join("\n\n");

test("the text is wrapped, scrolled and never leaves its panel", () => {
    for (const id of Object.keys(GUIDES) as GuideId[]) {
        const { reader } = read(guideText(readFileSync(guidePath(id, "es"), "utf8")));
        for (const width of [30, 60, 100]) {
            const lines = reader.render(width);
            assert.ok(lines.length <= Math.floor(24 * 0.85) + 1, id);
            for (const line of lines) {
                assert.ok(visibleWidth(line) <= width, `${id} ${width}`);
            }
        }
    }
});

test("it moves by lines, by pages and to both ends, and Esc closes it", () => {
    const r = read(LONG);
    assert.match(r.screen(), /Title[^]*Read only\.[^]*Paragraph 1\./);
    r.reader.handleInput("\x1b[F");
    assert.match(r.screen(), /Paragraph 60\./);
    assert.doesNotMatch(r.screen(), /Paragraph 1\.\s/);
    r.reader.handleInput("\x1b[H");
    r.reader.handleInput("\x1b[6~");
    assert.doesNotMatch(r.screen(), /Paragraph 1\.\s/);
    r.reader.handleInput("\x1b[A");
    r.reader.handleInput("\x1b");
    assert.equal(r.closed(), true);
});
