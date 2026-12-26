import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import { Talk } from "../../src/extensions/help/talk.ts";
import type { Selection } from "../../src/extensions/help/talk.ts";
import { options, searchable } from "../../src/extensions/help/topics.ts";
import { texts } from "../../src/extensions/help/texts.ts";

const DOWN = "\x1b[B";
const UP = "\x1b[A";
const ENTER = "\r";
const ESC = "\x1b";

afterEach(() => setLanguage("en"));

const theme = {
    fg: (_c: string, t: string) => t,
    bg: (_c: string, t: string) => t,
    bold: (t: string) => t,
} as unknown as Theme;

function create({ model = true } = {}) {
    const chosenOnes: Selection[] = [];
    let closed = false;
    const talk = new Talk({
        options,
        searchable,
        theme,
        hasModel: () => model,
        // Like "agent": the other lessons do not need it.
        needsModel: (topic) => topic === "agent",
        environment: {},
        onChoose: (e) => void chosenOnes.push(e),
        close: () => (closed = true),
    });
    const press = (...keys: string[]) => keys.forEach((t) => talk.handleInput(t));
    const balloon = () => plain(talk.balloonText());
    return { talk, chosenOnes, press, balloon, closed: () => closed };
}

const plain = (text: string) => text.replace(/\s+/g, " ");

// Inside the balloon's borders.
const WIDTH = 56;

test("each line measures the width and does not exceed the height given", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const mode of ["topics", "question"]) {
            const { talk, press } = create();
            if (mode === "question") {
                press(UP, ENTER);
            }
            for (const height of [3, 4, 5, 8, 13, 14, 20, 60]) {
                for (const width of [18, 38, WIDTH, 118]) {
                    const lines = talk.draw(width, height);
                    assert.ok(lines.length <= height, `${mode} ${width}x${height}: ${lines.length}`);
                    for (const line of lines) {
                        assert.equal(visibleWidth(line), width, `${mode} ${width}x${height}`);
                    }
                }
            }
        }
    }
});

test("the list does not jump when moving or searching, and the question shrinks the balloon", () => {
    const { talk, press } = create();
    const height = talk.draw(WIDTH, 30).length;
    const row = () => talk.draw(WIDTH, 30).findIndex((l) => l.includes("Basics"));
    const first = row();
    const width = talk.width;
    press(DOWN);
    assert.equal(row(), first);
    press(..."mcp");
    assert.equal(talk.width, width);
    assert.equal(talk.draw(WIDTH, 30).length, height);
    press(UP, ENTER);
    assert.ok(talk.draw(WIDTH, 30).length < height);
});

test("with few rows, the notice that a model is missing is still seen", () => {
    const { talk, press } = create({ model: false });
    press(ENTER);
    assert.match(talk.draw(WIDTH, 7).join(" "), /For this I need the agent/);
});

test("shows only the options, with the same margin on all sides", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        const { talk, balloon, press } = create();
        press(DOWN);
        assert.equal(balloon(), "");
        const lines = talk.draw(talk.width, 35);
        // All are seen, and nothing but them, the field and the footer.
        for (const { title } of options()) {
            assert.ok(lines.some((l) => l.includes(title)), title);
        }
        assert.ok(!lines.some((l) => /\d+\/\d+/.test(l)));
        assert.equal(lines[0]!.trim(), "");
        assert.ok(lines[1]!.includes(options()[0]!.group));
        assert.notEqual(lines.at(-2)!.trim(), "");
        assert.equal(lines.at(-1)!.trim(), "");
        // The longest line leaves on the right the same as on the left.
        assert.equal(Math.min(...lines.map((l) => l.length - l.trimEnd().length)), 3);
    }
});

test("if not all fit, it says which one it is at", () => {
    const { talk } = create();
    assert.ok(talk.draw(talk.width, 17).some((l) => l.includes(`1/${options().length}`)));
});

test("moving with the arrows and choosing", () => {
    const t = create();
    t.press(DOWN, ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "model" }]);
});

test("in Spanish, searching and choosing a topic", () => {
    setLanguage("es");
    const t = create();
    t.press(..."es un servidor", ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "mcp" }]);
});

test("asking something else opens the field, esc goes back and enter sends", () => {
    const t = create();
    t.press(UP, ENTER);
    assert.ok(t.balloon().includes(plain(texts().freeQuestion)));
    t.press(ESC);
    assert.equal(t.closed(), false);
    assert.equal(t.balloon(), "");
    t.press(ENTER);
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, []);
    t.press(..."hello");
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "question", text: "hello" }]);
});

test("what was searched without topics becomes the question", () => {
    const t = create();
    t.press(..."zzzz", ENTER, ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "question", text: "zzzz" }]);
});

test("without a model, null warns and does not send", () => {
    const t = create({ model: false });
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, []);
    assert.ok(t.balloon().includes(plain(texts().noModel)));
    t.press(UP, ENTER, ..."hello", ENTER);
    assert.deepEqual(t.chosenOnes, []);
    assert.ok(t.balloon().includes(plain(texts().noModel)));
});

test("0x08 deletes what was searched and, with the search empty, closes", () => {
    const t = create();
    t.press("m", "\x08");
    assert.equal(t.closed(), false);
    t.press("\x08");
    assert.equal(t.closed(), true);
});

test("a click on a topic chooses it", () => {
    const t = create();
    const lines = t.talk.draw(WIDTH, 40);
    const y = lines.findIndex((l) => l.includes("What is a provider?"));
    t.talk.handleMouse({ type: "click", button: "left", x: 10, y } as never);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "provider" }]);
});

// The workflow comes after the commands: found by moving down to it.
const toWorkflow = () => Array<string>(options().findIndex(({ id }) => id === "workflow")).fill(DOWN);

test("the workflow opens its own list, and esc or «Back» return to where it was", () => {
    const t = create();
    const screen = () => t.talk.draw(t.talk.width, 40).join("\n");
    t.press(...toWorkflow(), ENTER);
    assert.deepEqual(t.chosenOnes, []);
    assert.match(screen(), /ODD \(Organic Driven Development\)[^]*Subagents[^]*RDD: code review[^]*My rules[^]*‹ Back/);
    assert.doesNotMatch(screen(), /What is a model/);
    assert.match(screen(), /esc back/);

    // Back on the entry that led there.
    t.press(ESC);
    assert.equal(t.closed(), false);
    t.press(ENTER);
    assert.match(screen(), /ODD \(Organic Driven Development\)/);
    t.press(UP, ENTER);
    assert.match(screen(), /What is a model/);
    t.press(ESC);
    assert.equal(t.closed(), true);
});

test("from the list of guides one is chosen to be read, and the rules are opened", () => {
    setLanguage("es");
    const t = create();
    t.press(...toWorkflow(), ENTER, ..."guías", ENTER);
    assert.match(t.talk.draw(t.talk.width, 40).join("\n"), /Las reglas fijas[^]*Subagentes[^]*Explorador/);
    t.press(DOWN, ENTER);
    // Back to the workflow's list, where the rules are the next one.
    t.press(ESC, DOWN, ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "guide", id: "large-task" }, { kind: "my-rules" }]);
    t.press(ESC, ESC);
    assert.equal(t.closed(), true);
});

test("searching from the first list also finds what is inside the others", () => {
    const t = create();
    t.press(..."subag", ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "subagents" }]);
});
