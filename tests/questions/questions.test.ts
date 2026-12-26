import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getKeybindings, visibleWidth } from "@earendil-works/pi-tui";
import { questionTool, askQuestion } from "../../src/extensions/questions/tool.ts";
import { questions } from "../../src/extensions/questions/index.ts";
import { QuestionView } from "../../src/extensions/questions/view.ts";

const OPTIONS = [{ label: "npm", description: "the usual" }, { label: "pnpm" }];

function fakeUi(choose: (options: string[]) => string | undefined, written?: string) {
    const views: string[][] = [];
    return {
        views,
        ui: {
            select: async (_title: string, options: string[]) => {
                views.push(options);
                return choose(options);
            },
            input: async () => written,
        },
    };
}

test("returns the chosen option, without its description", async () => {
    const { ui, views } = fakeUi((options) => options[0]);
    assert.equal(await askQuestion(ui, "Which one?", OPTIONS), "npm");
    assert.deepEqual(views[0], ["1. npm (recommended) · the usual", "2. pnpm", "Other answer…"]);
});

test("lets another answer be written, and empty or Esc is not an answer", async () => {
    const another = (options: string[]) => options.at(-1);
    assert.equal(await askQuestion(fakeUi(another, " bun ").ui, "Which one?", OPTIONS), "bun");
    assert.equal(await askQuestion(fakeUi(another, "  ").ui, "Which one?", OPTIONS), undefined);
    assert.equal(await askQuestion(fakeUi(() => undefined).ui, "Which one?", OPTIONS), undefined);
});

test("without an answer, the agent stops", async () => {
    const { ui } = fakeUi(() => undefined);
    const result = await questionTool.execute(
        "1",
        { question: "Which one?", options: OPTIONS },
        undefined,
        undefined,
        { ui } as never,
    );
    assert.equal(result.terminate, true);
});

test("without an interface it is not among the tools", () => {
    for (const hasUI of [true, false]) {
        let activeOnes = ["read", "ask_user"];
        let onStart: Function = () => {};
        questions({
            registerTool() {},
            on: (_e: string, f: Function) => (onStart = f),
            getActiveTools: () => activeOnes,
            setActiveTools: (newOnes: string[]) => (activeOnes = newOnes),
        } as unknown as ExtensionAPI);
        onStart({}, { hasUI });
        assert.equal(activeOnes.includes("ask_user"), hasUI);
    }
});

const [UP, DOWN, ENTER, ESC] = ["\x1b[A", "\x1b[B", "\r", "\x1b"];
const plainTheme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

function view(options = OPTIONS, multiple = false) {
    const replies: (string | undefined)[] = [];
    const component = new QuestionView({
        question: "Which one?",
        options,
        multiple,
        theme: () => plainTheme as never,
        keys: getKeybindings(),
        done: (reply) => replies.push(reply),
    });
    const press = (...keys: string[]) => keys.forEach((key) => component.handleInput(key));
    const screen = () =>
        component
            .render(60)
            .map((line) => line.replace(/\x1b\[[0-9;]*m|\x1b_[^\x07]*\x07/g, "").trimEnd())
            .join("\n");
    return { component, replies, press, screen };
}

test("the first option is shown as recommended and answers with its own label", () => {
    const v = view();
    assert.match(v.screen(), /→ 1\. npm \(recommended\) · the usual/);
    assert.match(v.screen(), /2\. pnpm\n.*3\. Write your own answer…/);
    v.press(ENTER);
    assert.deepEqual(v.replies, ["npm"]);
    // A model that writes it already is not corrected.
    assert.doesNotMatch(view([{ label: "npm (Recommended)" }, { label: "pnpm" }]).screen(), /\(recommended\)/);
});

test("the last row is written in and sent, without a second box", () => {
    const v = view();
    v.press(DOWN, DOWN);
    // Empty, it is not an answer, and «j» and «k» are letters there.
    v.press(ENTER, "j", "k", " ", "b", "u", "n");
    assert.deepEqual(v.replies, []);
    assert.match(v.screen(), /→ 3\. jk bun/);
    for (const line of v.component.render(30)) {
        assert.ok(visibleWidth(line) <= 30);
    }
    // What was written stays if the user looks at the options again.
    v.press(UP);
    assert.match(v.screen(), /→ 2\. pnpm\n.*3\. jk bun/);
    v.press(DOWN, ENTER);
    assert.deepEqual(v.replies, ["jk bun"]);
});

test("moving stops at both ends and Esc is not an answer", () => {
    const v = view();
    v.press(UP, "j", "k", "j", ENTER);
    v.press(DOWN, DOWN, DOWN, ESC);
    assert.deepEqual(v.replies, ["pnpm", undefined]);
});

test("in pi's interface the tool shows the view, and stopping the agent closes it", async () => {
    const abort = new AbortController();
    let settings: unknown;
    const ui = {
        theme: plainTheme,
        custom: async (factory: Function, options: unknown) => {
            settings = options;
            return new Promise((done) => {
                factory({ requestRender() {} }, plainTheme, getKeybindings(), done);
                abort.abort();
            });
        },
    };
    const result = await questionTool.execute(
        "1",
        { question: "Which one?", options: OPTIONS },
        abort.signal,
        undefined,
        { ui, mode: "tui" } as never,
    );
    assert.equal(result.terminate, true);
    assert.deepEqual(settings, { blocked: { kind: "question", message: "Which one?" } });
});

test("with several answers, rows are marked and sent from the last one", () => {
    const v = view(OPTIONS, true);
    assert.match(v.screen(), /→ 1\. \[ \] npm \(recommended\)[^]*3\. \[ \] Write your own answer…\n.*Send/);
    // Nothing marked is not an answer.
    v.press(DOWN, DOWN, DOWN, ENTER);
    assert.deepEqual(v.replies, []);
    v.press(UP, UP, UP, ENTER, DOWN, " ");
    assert.match(v.screen(), /1\. \[✓\] npm[^]*→ 2\. \[✓\] pnpm/);
    // Marked again, it is unmarked.
    v.press(" ", ENTER);
    // In the field, space is a letter and enter goes on to sending.
    v.press(DOWN, "a", " ", "b", ENTER);
    assert.match(v.screen(), /3\. \[✓\] a b\n.*→ Send/);
    v.press(ENTER);
    assert.deepEqual(v.replies, ["npm; pnpm; a b"]);
});

test("without an interface of its own, each pick marks until sending", async () => {
    const picks = [0, 1, 0, -1];
    const { ui, views } = fakeUi((options) => options.at(picks.shift()!));
    assert.equal(await askQuestion(ui, "Which ones?", OPTIONS, undefined, true), "pnpm");
    assert.match(views[1]![0]!, /^\[✓\] 1\. npm/);
    assert.match(views[3]![0]!, /^\[ \] 1\. npm/);
});
