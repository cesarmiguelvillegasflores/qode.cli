import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import type { Tree, File } from "../../src/shared/changes.ts";
import { Editor } from "../../src/shared/editor/editor.ts";
import { setLanguage } from "../../src/shared/language.ts";
import { changes } from "../../src/extensions/changes/index.ts";
import { texts } from "../../src/extensions/changes/texts.ts";
import { View } from "../../src/extensions/changes/view.ts";

afterEach(() => setLanguage("en"));

const ENTER = "\r";
const ESC = "\x1b";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const CTRL_R = "\x12";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    bold: (text: string) => text,
} as any;

const tree = (files: File[], name = "recipes", branch = "main"): Tree => ({
    name, branch, changes: { root: `/r/${name}`, base: "x", files },
});

function prepare(
    list: File[] | Tree[],
    diffs: Record<string, string[] | undefined> = {},
    rows = 30,
    initial?: string,
    // What they contain when edited; without it, they cannot be opened.
    content?: string,
) {
    const fromTrees = list.length > 0 && "changes" in list[0]!;
    const trees = fromTrees ? (list as Tree[]) : [tree(list as File[])];
    const status = { trees, saved: "", released: 0, always: false };
    let closed = false;
    const readItems: string[] = [];
    const copiedItems: string[] = [];
    const edited: [string, number | undefined][] = [];
    const inItsOwn: [string, number | undefined][] = [];
    const view = new View({
        trees,
        initial,
        openEditor: async ({ file, path }, line, close) => {
            edited.push([file.path, line]);
            if (content === undefined) {
                return "does not open";
            }
            const editor = new Editor({
                path,
                content,
                line,
                save: async (text) => {
                    status.saved = text;
                    return { kind: "saved", bytes: Buffer.alloc(0) };
                },
                reload: async () => undefined,
                colorize: () => [],
                copy: () => {},
                theme,
                redraw: () => {},
                close,
            });
            return {
                editor,
                release: () => {
                    status.released++;
                    editor.dispose();
                },
            };
        },
        reread: async () => status.trees,
        readDiff: async ({ file: { path } }) => {
            readItems.push(path);
            return diffs[path];
        },
        colorize: () => [],
        copy: (text) => copiedItems.push(text),
        theme,
        terminalRows: () => rows,
        border: (text) => text,
        redraw: () => {},
        openLazygit: () => {},
        openInItsOwn: ({ file }, line) => inItsOwn.push([file.path, line]),
        alwaysInItsOwn: () => status.always,
        close: () => (closed = true),
    });
    const see = (width = 100) => {
        const lines = view.render(width);
        // Full screen.
        assert.equal(lines.length, Math.max(4, rows));
        for (const line of lines) {
            assert.equal(visibleWidth(line), width, JSON.stringify(line));
        }
        return lines.map(stripTerminalSequences).join("\n");
    };
    return {
        see,
        closed: () => closed,
        edited,
        inItsOwn,
        status,
        view,
        readItems,
        copiedItems,
        mouse: async (type: "press" | "drag" | "click" | "wheel", x: number, y: number, width = 100, wheelDelta?: number) => {
            const height = view.render(width).length;
            view.handleMouse({ type, button: "left", x, y, height, wheelDelta } as TuiMouseEvent);
            await new Promise((follow) => setImmediate(follow));
        },
        press: async (...keys: string[]) => {
            for (const key of keys) {
                view.handleInput(key);
                await new Promise((follow) => setImmediate(follow));
            }
        },
    };
}

const A: File = { path: "src/a.ts", kind: "modified", more: 2, less: 1 };
const B: File = { path: "b.ts", kind: "added", more: 9, less: 0, untracked: true };

const DIFFS = { "src/a.ts": ["@@ -1 +1,2 @@", "-one", "+two", "+three"], "b.ts": [] };

test("the branch and the folder with their files and, beside, the chosen one's diff", async () => {
    const v = prepare([A, B], DIFFS);
    assert.match(v.see(), /■ CHANGES · 1 worktree ─+ 2 files · \+11 -1 ─╮/);
    assert.match(v.see(), /│ Reading…/);
    // Any key gives time to read it.
    await v.press("\x1b[A");
    const list = v.see();
    assert.match(list, /│ main · recipes +│[^]*▌ M src\/a\.ts +\+2 -1 │[^]*A b\.ts +\+9 -0/);
    assert.match(list, /│ M src\/a\.ts +\+2 -1 │\n[^]*│ 1 - one[^]*│ 1 \+ two[^]*│ 2 \+ three[^]*1\/2/);
    await v.press(DOWN);
    assert.match(v.see(), /│ A b\.ts [^]*No line changed[^]*▌ A b\.ts[^]*2\/2/);
    // There are no more files.
    await v.press(DOWN);
    assert.match(v.see(), /2\/2/);
    await v.press(ESC);
    assert.equal(v.closed(), true);
});

test("Enter passes the keyboard to the diff, with its keys, and Esc gives it back", async () => {
    const v = prepare([A, B], DIFFS);
    await v.press(ENTER, RIGHT);
    assert.match(v.see(), /▌ M src[^]*1\/2/);
    await v.press(ESC);
    assert.equal(v.closed(), false);
    // The letters belong to the search again.
    await v.press("e");
    assert.deepEqual(v.edited, []);
    await v.press(ESC);
    assert.equal(v.closed(), true);
});

test("searching changes the list and the diff", async () => {
    const v = prepare([A, B], DIFFS);
    await v.press("b", ".");
    assert.doesNotMatch(v.see(), /a\.ts/);
    assert.match(v.see(), /▌ A b\.ts[^]*1\/1/);
    await v.press("z", ENTER, "\t");
    assert.match(v.see(), /No matching files/);
    assert.deepEqual(v.edited, []);
});

test("scrolls without going past, from the list too, and Ctrl+R closes from the diff", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `+row-${i}.`);
    const v = prepare([A], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lines] });
    await v.press(ENTER);
    v.see();
    await v.press(...Array(25).fill(DOWN));
    assert.doesNotMatch(v.see(), /row-0\./);
    assert.match(v.see(), /row-1\./);
    await v.press("\x1b[1;5F");
    assert.match(v.see(), /row-59\./);
    await v.press("\x1b[1;5H");
    assert.match(v.see(), /row-0\./);
    await v.press(ESC, "\x1b[6~");
    assert.doesNotMatch(v.see(), /row-0\./);
    await v.press("\x1b[5~");
    assert.match(v.see(), /row-0\./);
    await v.press(ENTER, CTRL_R);
    assert.equal(v.closed(), true);
});

test("going through the list fast only reads the first and the last, and does not repeat", async () => {
    const files = Array.from({ length: 9 }, (_, i) => ({ ...A, path: `${i}.ts` }));
    const v = prepare(files);
    // All at once, with no time to read.
    await Promise.all(Array.from({ length: 8 }, () => v.press(DOWN)));
    await v.press("\x1b[A", DOWN);
    assert.deepEqual(v.readItems, ["0.ts", "8.ts", "7.ts"]);
});

test("on a narrow terminal the list and the diff take turns", async () => {
    const v = prepare([A, B], DIFFS);
    assert.doesNotMatch(v.see(60), /one/);
    await v.mouse("click", 5, 4, 60);
    assert.match(v.see(60), /1 - one/);
    assert.doesNotMatch(v.see(60), /recipes/);
    await v.press(ESC);
    assert.match(v.see(60), /recipes/);
});

test("the mouse picks a file, and the wheel moves what is under it", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `+row-${i}.`);
    const v = prepare([A, B], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lines], "b.ts": [] });
    await v.press("\x1b[A");
    await v.mouse("wheel", 60, 10, 100, 3);
    assert.match(v.see(), /▌ M src\/a\.ts/);
    assert.doesNotMatch(v.see(), /row-2\./);
    await v.mouse("wheel", 5, 10, 100, 3);
    assert.match(v.see(), /▌ A b\.ts/);
    const row = v.see().split("\n").findIndex((line) => line.includes("src/a.ts"));
    await v.mouse("click", 5, row);
    assert.match(v.see(), /▌ M src\/a\.ts/);
    // A title cannot be chosen.
    await v.mouse("click", 5, row - 1);
    assert.match(v.see(), /tab edit/);
    // In the diff, the keyboard passes to it.
    await v.mouse("press", 60, 10);
    assert.match(v.see(), /e edit/);
});

test("no line leaves the panel, not even on tiny terminals", async () => {
    const longOne = "x日".repeat(100);
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const [width, rows] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
            const file = { ...A, path: `folder/${longOne}.ts` };
            const v = prepare([file], { [file.path]: ["@@ -1 +1 @@ " + longOne, `+${longOne}`] }, rows);
            v.see(width);
            await v.press(ENTER);
            v.see(width);
        }
    }
});

test("says why the content is not seen", async () => {
    const v = prepare([{ ...A, opaque: true, more: 0, less: 0 }]);
    await v.press(ENTER);
    assert.doesNotMatch(v.see().split("\n").slice(1).join("\n"), /\+0/);
    assert.match(v.see(), /binary/);
});

test("without changes or without git it warns instead of opening", async () => {
    const commands = new Map<string, any>();
    const notices: string[] = [];
    let code = 1;
    changes({
        on() {},
        events: { on() {} },
        registerCommand: (name: string, options: unknown) => commands.set(name, options),
        exec: async (_c: string, args: string[]) => ({
            code: code,
            stdout: args.includes("rev-parse") ? "/repo\n" : "",
        }),
    } as unknown as ExtensionAPI);
    const ctx = { cwd: "/repo", mode: "print", ui: { notify: (text: string) => notices.push(text) } };
    const { handler } = commands.get("qode:changes");
    await handler("", ctx);
    code = 0;
    await handler("", ctx);
    assert.deepEqual(notices, [texts().noGit, texts().noChanges]);
});

test("can be opened already on a file, and 'e' edits it at its first change", async () => {
    const deleted: File = { path: "z.ts", kind: "deleted", more: 0, less: 1 };
    const diffs = { "src/a.ts": ["@@ -4 +4,2 @@", " same", "+two"], "z.ts": ["@@ -1 +0,0 @@", "-x"] };
    const v = prepare([B, A, deleted], diffs, 30, join("/r/recipes/src/a.ts"));
    // The first key gives time to read the diff.
    await v.press("\x1b[A", "e");
    assert.deepEqual(v.edited, [["src/a.ts", 5]]);
    // A deleted file cannot be edited.
    assert.match(v.see(), /does not open/);
    await v.press(ESC);
    assert.equal(v.closed(), true);
    const another = prepare([B, A, deleted], diffs, 30, join("/r/recipes/z.ts"));
    await another.press("\x1b[A", "e");
    assert.match(another.see(), /1 - x/);
    assert.deepEqual(another.edited, []);
});

test("can also be edited from the list with Tab and by pressing the button", async () => {
    const deleted: File = { path: "z.ts", kind: "deleted", more: 0, less: 1 };
    const v = prepare([A, deleted], { "src/a.ts": ["@@ -4 +4,2 @@", " same", "+two"], "z.ts": [] });
    // Still without reading its diff.
    await v.press("\t");
    assert.deepEqual(v.edited, [["src/a.ts", undefined]]);
    await v.press(DOWN, "\x1b[A");
    const button = (text: string) => v.see().split("\n").at(-2)!.indexOf(text);
    await v.mouse("click", button("tab edit"), 28);
    await v.press(DOWN, "\x1b[A");
    await v.mouse("click", button("scroll"), 28);
    assert.deepEqual(v.edited.slice(1), [["src/a.ts", 5]]);
    await v.press(ENTER);
    await v.mouse("click", button("e edit"), 28);
    assert.equal(v.edited.length, 3);
    await v.press(ESC, DOWN, ENTER);
    assert.doesNotMatch(v.see(), /e edit/);
});

test("shows all the worktrees, and searching leaves those that match", async () => {
    const v = prepare([tree([], "recipes", "main"), tree([A, B], "recipes-dev", "dev")], DIFFS);
    assert.match(v.see(), /CHANGES · 2 worktrees/);
    assert.match(v.see(), /│ main · recipes +no changes │[^]*│ dev · recipes-dev +│[^]*▌ M src/);
    await v.press("b", ".");
    assert.doesNotMatch(v.see(), /main · recipes |a\.ts/);
    assert.match(v.see(), /dev · recipes-dev/);
    setLanguage("es");
    assert.match(prepare([tree([A], "x".repeat(60), "y".repeat(60))]).see(), /CAMBIOS · 1 worktree /);
});

test("edits in the diff's place, and on closing returns with what was saved", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "one\ntwo");
    await v.press(ENTER, "e");
    // The list is still there, and the keys belong to the editor.
    assert.match(v.see(), /main · recipes +│ 1 {2}one +│\n│ ▌ M src\/a\.ts +\+2 -1 │ 2 {2}two/);
    assert.match(v.see(), /ctrl\+s save/);
    await v.press("e", CTRL_R);
    assert.equal(v.closed(), false);
    assert.match(v.see(), /●/);
    await v.press("\x13");
    assert.match(v.status.saved, /^e?one\ne?two$/);
    v.status.trees = [tree([{ ...A, more: 7 }, B])];
    await v.press(ESC);
    assert.equal(v.status.released, 1);
    assert.match(v.see(), /▌ M src\/a\.ts +\+7 -1/);
    // Its diff is read again, and the keyboard stays in it.
    assert.deepEqual(v.readItems, ["src/a.ts", "src/a.ts"]);
    assert.match(v.see(), /e edit/);
});

test("going to another file with unsaved changes asks, and without them it goes", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "one\ntwo");
    const rowOf = (text: string) => v.see().split("\n").findIndex((line) => line.includes(text));
    await v.press("\t", "x");
    await v.mouse("click", 6, rowOf("A b.ts"));
    assert.match(v.see(), /You have unsaved changes/);
    assert.match(v.see(), /▌ M src/);
    // The footer button that discards.
    await v.mouse("click", v.see().split("\n").at(-2)!.indexOf("Discard"), 28);
    assert.equal(v.status.released, 1);
    await v.press("\t");
    await v.mouse("click", 6, rowOf("A b.ts"));
    assert.match(v.see(), /▌ A b\.ts/);
    assert.equal(v.status.released, 2);
    assert.equal(v.status.saved, "");
});

test("if editing a file leaves it without changes, picks the next one, and on closing releases the editor", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "one");
    await v.press("\t");
    v.status.trees = [tree([B])];
    await v.press(ESC);
    assert.match(v.see(), /▌ A b\.ts[^]*1\/1/);
    await v.press("\t");
    v.status.trees = [tree([])];
    await v.press(ESC);
    assert.match(v.see(), /recipes +no changes/);
    const another = prepare([A], DIFFS, 30, undefined, "one");
    await another.press("\t");
    another.view.dispose();
    assert.equal(another.status.released, 1);
});

test("with the editor open nothing leaves the panel either", async () => {
    for (const [width, rows] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
        const v = prepare([A], DIFFS, rows, undefined, `${"x日".repeat(90)}\n\ttwo`);
        v.see(width);
        await v.press("\t", "a");
        v.see(width);
        await v.press(ESC);
        v.see(width);
    }
});

const WHOLE = {
    "src/a.ts": ["@@ -1,6 +1,6 @@", " zero", "-one", "+ONE", " two", " \tthree", "+four", "-five"],
};
const SHIFT_DOWN = "\x1b[1;2B";

test("moves through the whole file, selects with shift, copies and jumps between changes", async () => {
    const v = prepare([A], WHOLE);
    await v.press(ENTER, DOWN);
    // Starts at the first change.
    await v.press("\x1b[A", SHIFT_DOWN, SHIFT_DOWN, "\x03");
    assert.deepEqual(v.copiedItems, ["one\nONE\n"]);
    // Esc first removes the selection.
    await v.press(ESC);
    assert.match(v.see(), /e edit/);
    await v.press("]", "e");
    assert.deepEqual(v.edited, [["src/a.ts", 5]]);
    // From a removed line, the next one that remains.
    await v.press("[", "e");
    assert.deepEqual(v.edited[1], ["src/a.ts", 2]);
    await v.press(ESC, ESC);
    assert.equal(v.closed(), true);
});

test("dragging selects, and a click moves the cursor", async () => {
    const v = prepare([A], WHOLE);
    await v.press("\x1b[A");
    const text = v.see().split("\n");
    const row = text.findIndex((line) => line.includes("- one"));
    const col = text[row]!.indexOf("one");
    await v.mouse("press", col + 1, row);
    await v.mouse("drag", col + 2, row + 1);
    await v.press("\x03");
    assert.deepEqual(v.copiedItems, ["ne\nON"]);
    await v.mouse("press", col, row);
    await v.press("\x03");
    // With nothing selected, ctrl+c goes back to the list.
    assert.match(v.see(), /tab edit/);
});

test("ctrl+e opens the file in the user's editor, and with 'always' the others too", async () => {
    const p = prepare([A, B]);
    assert.match(p.see(150), /tab edit +ctrl\+e my editor/);
    await p.press("\x05");
    assert.deepEqual(p.inItsOwn.map(([path]) => path), [A.path]);
    assert.deepEqual(p.edited, []);
    p.view.announce("it could not");
    assert.match(p.see(), /it could not/);

    p.status.always = true;
    await p.press("\t");
    assert.equal(p.inItsOwn.length, 2);
    assert.deepEqual(p.edited, []);
    assert.doesNotMatch(p.see(150), /my editor/);
});

test("what was deleted is not opened in any editor", async () => {
    const p = prepare([{ path: "c.ts", kind: "deleted", more: 0, less: 3 }]);
    await p.press("\x05");
    assert.deepEqual(p.inItsOwn, []);
});

test("the review lists what is left and what was seen, and alt+v moves a file between them", async () => {
    const file = (path: string): File => ({ path, kind: "modified", more: 1, less: 0 });
    const section = (name: "pending" | "reviewed", ...paths: string[]): Tree => ({
        ...tree(paths.map(file)),
        section: name,
    });
    let trees = [section("pending", "a.js", "b.js"), section("reviewed", "c.js")];
    const marked: [string, boolean][] = [];
    let all = 0;
    const view = new View({
        trees,
        review: {
            mark: async (picked, seen) => {
                marked.push([picked.file.path, seen]);
                trees = seen
                    ? [section("pending", "b.js"), section("reviewed", "a.js", "c.js")]
                    : [section("pending", "b.js", "c.js"), section("reviewed", "a.js")];
                return true;
            },
            markAll: async () => (all++, true),
        },
        reread: async () => trees,
        openEditor: async () => "no",
        openInItsOwn: () => {},
        alwaysInItsOwn: () => false,
        openLazygit: () => {},
        readDiff: async () => [],
        colorize: () => [],
        copy: () => {},
        theme,
        terminalRows: () => 20,
        border: (text) => text,
        redraw: () => {},
        close: () => {},
    });
    const see = () => view.render(130).map(stripTerminalSequences);
    // The list, its column only.
    const column = () => see().slice(1, -3).map((line) => line.slice(2).split("│")[0]!.trimEnd()).filter((line) => line !== "");
    const press = async (key: string) => {
        view.handleInput(key);
        await new Promise((done) => setImmediate(done));
    };
    assert.match(see()[0]!, /CHANGES · 1 worktree/);
    assert.deepEqual(column().slice(1).map((line) => line.replace(/ +\+1 -0$/, "")), [
        "main · recipes",
        "TO REVIEW 2",
        "▌ M a.js",
        "  M b.js",
        "REVIEWED 1",
        "✓ M c.js",
    ]);
    assert.match(see().at(-2)!, /alt\+v mark reviewed .*alt\+t all reviewed/);

    await press("\x1bv");
    // The next one to review is chosen, not the one that went down.
    assert.match(column().join("\n"), /TO REVIEW 1\n▌ M b\.js[^]*REVIEWED 2/);

    await press(DOWN);
    await press(DOWN);
    assert.match(see().at(-2)!, /alt\+v review again/);
    await press("\x1bv");
    assert.deepEqual(marked, [["a.js", true], ["c.js", false]]);
    await press("\x1bt");
    assert.equal(all, 1);
});
