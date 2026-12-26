import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { editedByAi } from "../../src/shared/edits.ts";
import { changeList, collect } from "../../src/extensions/sidebar/changes.ts";
import { INNER } from "../../src/extensions/sidebar/box.ts";
import { drawList } from "../../src/extensions/sidebar/list.ts";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    strikethrough: (text: string) => `\x1b[9m${text}\x1b[29m`,
} as any;

let ids = 0;
function call(name: string, path: unknown, isError: boolean | null = false): SessionEntry[] {
    const id = `t${ids++}`;
    const messages: object[] = [{ role: "assistant", content: [{ type: "toolCall", id, name, arguments: { path } }] }];
    if (isError !== null) {
        messages.push({ role: "toolResult", toolCallId: id, isError, content: [] });
    }
    return messages.map((message) => ({ type: "message", message })) as unknown as SessionEntry[];
}

function folder(t: TestContext) {
    const path = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
}

test("the agent's: only edit and write that ended well, without repeating and the last first", (t) => {
    const dir = folder(t);
    const entries = [
        ...call("write", "a.ts"),
        ...call("edit", join(dir, "b.ts")),
        ...call("edit", "./a.ts"),
        ...call("edit", "failure.ts", true),
        ...call("edit", "a-medias.ts", null),
        ...call("read", "seen.ts"),
        ...call("write", 7),
        ...call("write", "file://%zz"),
    ];
    assert.deepEqual(editedByAi(entries, dir), [join(dir, "a.ts"), join(dir, "b.ts")]);
});

test("only what is uncommitted, with the agent's marked, also through a link", (t) => {
    const dir = folder(t);
    mkdirSync(join(dir, "real"));
    symlinkSync(join(dir, "real"), join(dir, "link"));
    ["a.ts", "now.ts", "other.ts"].forEach((name, i) => {
        writeFileSync(join(dir, "real", name), "");
        utimesSync(join(dir, "real", name), i + 1, i + 1);
    });
    const project = join(dir, "link");
    const theirItems = editedByAi(["a.ts", "now.ts", "created-and-deleted.ts"].flatMap((r) => call("write", r)), project);
    const change = (path: string) => ({ path, kind: "modified", more: 1, less: 0 }) as const;
    const changes = { root: join(dir, "real"), base: "x", files: [change("a.ts"), change("deleted.ts"), change("other.ts")] };
    assert.deepEqual(
        collect(theirItems, changes, project).map(({ visible, byAi, change }) => [visible, byAi, !!change]),
        [["other.ts", false, true], ["a.ts", true, true], ["deleted.ts", false, true]],
    );
    // Without git the agent's remain.
    assert.deepEqual(collect(theirItems, undefined, project).map(({ visible }) => visible), ["now.ts", "a.ts"]);
    // With everything committed none is left.
    assert.deepEqual(collect(theirItems, { ...changes, files: [] }, project), []);
    // Those outside the project carry the whole path.
    const outside = join(dir, "outside.ts");
    writeFileSync(outside, "");
    assert.equal(collect([outside], undefined, project)[0]!.visible, outside);
});

test("no row goes off, and paths cannot paint on the screen", () => {
    const seen = (path: string, more: number) => ({
        path, visible: path, byAi: true, change: { path, kind: "deleted", more, less: 12345 } as const,
    });
    const list = changeList([seen("src/" + "folder/".repeat(9) + "a.ts", 99999), seen("\x1b[2J日.ts", 0)], theme);
    for (const { line } of list.half) {
        assert.equal(visibleWidth(line), INNER);
        assert.ok(!line.includes("\x1b[2J"));
    }
    assert.match(stripTerminalSequences(list.half[0]!.line), /^✦ ….*a\.ts +\+99999 -12345$/);
    assert.match(list.down[0]!.line, /ctrl\+r/i);
});

test("shows only the first 5, with the total of all", () => {
    const files = Array.from({ length: 12 }, (_, i) => ({
        path: `/p/${i}.ts`, visible: `${i}.ts`, byAi: false,
        change: { path: `${i}.ts`, kind: "modified", more: 1, less: 0 } as const,
    }));
    const list = changeList(files, theme);
    assert.deepEqual(list.half.map(({ id }) => id), [0, 1, 2, 3, 4].map((i) => `/p/${i}.ts`));
    assert.match(list.down[0]!.line, /\+12$/);
});

test("without files it says so, and there is nothing to choose", () => {
    assert.deepEqual(drawList(changeList([], theme), 5, undefined, theme), {
        lines: ["No changes yet"], ids: [],
    });
});
