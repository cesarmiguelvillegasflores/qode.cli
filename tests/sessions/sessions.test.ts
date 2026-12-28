import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setLanguage } from "../../src/shared/language.ts";
import { firstMessageOf, sessionTitle } from "../../src/shared/session.ts";
import { sessions } from "../../src/extensions/sessions/index.ts";
import { age, summarize } from "../../src/extensions/sessions/sessions.ts";
import type { Session } from "../../src/extensions/sessions/sessions.ts";
import { View } from "../../src/extensions/sessions/view.ts";
import type { Selection } from "../../src/extensions/sessions/view.ts";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";

afterEach(() => setLanguage("en"));

const ENTER = "\r";
const ESC = "\x1b";
const TAB = "\t";
const DOWN = "\x1b[B";
const ALT_R = "\x1br";
const ERASE_ALL = "\x15";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    bold: (text: string) => text,
} as any;

const info = (id: string, firstMessage: string, messageCount = 2, name?: string) =>
    ({ id, firstMessage, messageCount, name, modified: new Date(0), path: `/${id}` }) as any;
const CURRENT = { id: "me", path: "/me", firstMessageText: "mine" };

function prepare(sessions: Session[], saves = true) {
    const chosenOnes: Selection[] = [];
    const names: [string, string][] = [];
    let closed = false;
    const view = new View({
        sessions,
        now: 0,
        onChoose: (selectionMade) => chosenOnes.push(selectionMade),
        rename: ({ id }, name) => {
            names.push([id, name]);
            return saves;
        },
        theme,
        terminalRows: () => 30,
        border: (text) => text,
        close: () => (closed = true),
    });
    view.focused = true;
    return {
        chosenOnes,
        names,
        closed: () => closed,
        press: (...keys: string[]) => keys.forEach((key) => view.handleInput(key)),
        see: (width = 78) => {
            const lines = view.render(width);
            for (const line of lines) {
                assert.equal(visibleWidth(line), width, JSON.stringify(line));
            }
            return lines.map(stripTerminalSequences).join("\n");
        },
    };
}

test("says how long ago it was", () => {
    const does = (minutes: number) => age(0, minutes * 60_000);
    assert.deepEqual(
        [0, 5, 59, 60, 1439, 1440, 13 * 1440, 14 * 1440].map(does),
        ["now", "5m", "59m", "1h", "23h", "1d", "13d", "2w"],
    );
    // A clock that fell behind does not give negative times.
    assert.equal(does(-5), "now");
});

test("the title is the name or, failing that, the first message with text", () => {
    assert.equal(sessionTitle("Named", "hello"), "Named");
    assert.equal(sessionTitle(undefined, "\n hello\n\nmundo"), "hello mundo");
    assert.equal(sessionTitle(undefined, "x".repeat(9999)).length, 200);
    const message = (role: string, content: unknown) => ({ type: "message", message: { role, content } }) as any;
    const image = [{ type: "image" }];
    const text = [{ type: "text", text: "mira" }];
    assert.equal(
        firstMessageOf([message("assistant", text), message("user", image), message("user", text), message("user", "z")]),
        "mira",
    );
    assert.equal(firstMessageOf([]), undefined);
});

test("the current one goes first, even if not saved, and the empty ones do not come out", () => {
    const savedOnes = [info("a", "hello"), info("b", "x", 2, "Named"), info("c", "", 0)];
    assert.deepEqual(
        summarize(savedOnes, CURRENT, 7).map(({ id, current, modified }) => [id, current, modified]),
        [["me", true, 7], ["a", false, 0], ["b", false, 0]],
    );
    const withItsOwn = summarize([...savedOnes, info("me", "mine")], CURRENT, 7);
    assert.deepEqual(withItsOwn.map(({ id }) => id), ["me", "a", "b"]);
    assert.equal(withItsOwn[0]!.modified, 0);
});

test("lists the sessions and opens the chosen one, a new one or all", () => {
    const v = prepare(summarize([info("a", "hello"), info("b", "\x1b[2Jx")], CURRENT, 0));
    assert.match(v.see(), /Current[^]*mine +now[^]*Earlier in this project[^]*hello[^]*More[^]*New session[^]*See all +\/resume/);
    assert.ok(!v.see().includes("\x1b[2J"));
    v.press(DOWN, ENTER, DOWN, DOWN, ENTER, DOWN, ENTER, DOWN, ENTER);
    assert.deepEqual(
        v.chosenOnes.map((oneOf) => (oneOf.kind === "session" ? oneOf.session.id : oneOf.kind)),
        ["a", "new", "parallel", "all"],
    );
    v.press(ALT_R);
    assert.equal(v.closed(), true);
});

test("Tab renames the chosen one and returns to it", () => {
    const v = prepare(summarize([info("a", "hello"), info("b", "goodbye", 2, "Old")], CURRENT, 0));
    v.press(DOWN, TAB);
    assert.match(v.see(), /Rename session/);
    v.press(..."My title", ENTER);
    assert.deepEqual(v.names, [["a", "My title"]]);
    assert.match(v.see(), /My title[^]*2\/6/);
    // Again: it starts with the new name, and without changes saves nothing.
    v.press(TAB, ENTER);
    assert.equal(v.names.length, 1);
    // Empty removes it, and Esc does not save.
    v.press(DOWN, TAB, "z", ESC);
    assert.match(v.see(), /Old/);
    v.press(TAB, ERASE_ALL, ENTER);
    assert.deepEqual(v.names.at(-1), ["b", ""]);
    assert.match(v.see(), /goodbye/);
    assert.equal(v.closed(), false);
});

test("renaming keeps what was searched, and what is not a session is not renamed", () => {
    const v = prepare(summarize([info("a", "hello"), info("b", "goodbye")], CURRENT, 0));
    v.press(..."goo", TAB, ..."gooseberry", ENTER);
    assert.deepEqual(v.names, [["b", "gooseberry"]]);
    assert.match(v.see(), /gooseberry[^]*1\/1/);
    const another = prepare(summarize([], CURRENT, 0));
    another.press(DOWN, TAB);
    assert.match(another.see(), /New session/);
});

test("if it could not be saved, the typed name is still there", () => {
    const v = prepare(summarize([], CURRENT, 0), false);
    v.press(TAB, ..."Newname", ENTER);
    assert.match(v.see(), /Rename session[^]*Newname/);
});

test("nothing leaves the panel, in both languages and at any width", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        const v = prepare(summarize([info("a", "日x".repeat(60))], { ...CURRENT, firstMessageText: "日".repeat(99) }, 0));
        [20, 40, 78].forEach(v.see);
        v.press(TAB);
        [20, 40, 78].forEach(v.see);
    }
});

test("before switching sessions it asks only if the agent is working, and on refusing it goes on", async () => {
    let before: any;
    sessions({
        on: (event: string, f: unknown) => event === "session_before_switch" && (before = f),
        events: { on() {} },
        registerCommand() {},
        registerMessageRenderer() {},
    } as any);
    const change = async (isFree: boolean, reply: boolean, mode = "tui") => {
        let questions = 0;
        let working = 0;
        const result = await before({ reason: "new" }, {
            mode,
            isIdle: () => isFree,
            ui: { select: async (_t: string, [yes, no]: string[]) => (questions++, reply ? yes : no), setWorkingVisible: () => working++ },
        });
        return [result?.cancel === true, questions, working];
    };
    assert.deepEqual(await change(true, false), [false, 0, 0]);
    assert.deepEqual(await change(false, true), [false, 1, 0]);
    assert.deepEqual(await change(false, false), [true, 1, 1]);
    assert.deepEqual(await change(false, false, "print"), [false, 0, 0]);
});

test("a session of another working copy says its branch", () => {
    const other = { ...info("o", "cart"), branch: "feat/cart" };
    const shown = prepare(summarize([other], CURRENT, 0)).see(78);
    assert.match(shown, /cart +feat\/cart · now/);
});

test("one of a deleted worktree says so", () => {
    const old = { ...info("o", "cart"), branch: "cart", gone: { home: "/p" } };
    assert.match(prepare(summarize([old], CURRENT, 0)).see(78), /cart +cart \(deleted\) · now/);
});
