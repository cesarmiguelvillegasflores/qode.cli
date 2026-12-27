import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getKeybindings } from "@earendil-works/pi-tui";
import { LANGUAGE_EVENT, LANGUAGES, setLanguage } from "../../src/shared/language.ts";
import { MODE_STATUS, PLAN_MODE_EVENT, PLAN_TOOL, carryMode, currentMode, setMode } from "../../src/shared/mode.ts";
import { PLAN_EVENT } from "../../src/shared/tasks.ts";
import { QuestionView } from "../../src/shared/questionView.ts";
import { modes } from "../../src/extensions/modes/index.ts";
import { texts } from "../../src/extensions/modes/texts.ts";

afterEach(() => {
    setMode("manual");
    setLanguage("en");
});

const SHIFT_TAB = "\x1b[Z";
const STEPS = ["Read", "Cambiar"];

function prepare({ mode = "tui", activeOnes = ["read", "edit"] } = {}) {
    const handlers = new Map<string, Function>();
    const commands = new Map<string, any>();
    const subscribers = new Map<string, Function>();
    let tool: any;
    let key: Function | undefined;
    const editor = { actionHandlers: new Map(), onSubmit() {} };
    const status = { focus: editor as unknown, activeOnes, reply: undefined as string | undefined, written: "" };
    const statuses = new Map<string, string>();
    const notices: string[] = [];
    const emitted: [string, unknown][] = [];
    const questions: any[] = [];
    modes({
        on: (event: string, f: Function) => handlers.set(event, f),
        registerTool: (definition: unknown) => (tool = definition),
        registerCommand: (name: string, options: unknown) => commands.set(name, options),
        getActiveTools: () => status.activeOnes,
        setActiveTools: (names: string[]) => (status.activeOnes = names),
        events: {
            on: (event: string, f: Function) => subscribers.set(event, f),
            emit: (event: string, data: unknown) => event === PLAN_EVENT && emitted.push([event, data]),
        },
    } as unknown as ExtensionAPI);
    const ctx = {
        mode,
        ui: {
            theme: { fg: (color: string, text: string) => `<${color}>${text}`, bold: (text: string) => text },
            setStatus: (settingKey: string, text: string) => statuses.set(settingKey, text),
            notify: (text: string) => notices.push(text),
            onTerminalInput: (f: Function) => (key = f),
            // getTui asks for the TUI this way; a question is answered with `reply`.
            custom: async (create: Function) => {
                const tui = { getFocusedComponent: () => status.focus, requestRender() {} };
                const view = create(tui, {}, getKeybindings(), () => {});
                if (view instanceof QuestionView) {
                    questions.push(view);
                    return status.reply;
                }
                return undefined;
            },
            select: async (_title: string, options: string[]) => {
                questions.push(options);
                return status.reply;
            },
            input: async () => status.written,
        },
    };
    const start = () => handlers.get("session_start")!({ reason: "startup" }, ctx);
    start();
    return {
        status,
        notices,
        emitted,
        questions,
        commands,
        start,
        changeLanguage: () => subscribers.get(LANGUAGE_EVENT)!(),
        askForPlan: () => subscribers.get(PLAN_MODE_EVENT)!(undefined),
        indicator: () => statuses.get(MODE_STATUS),
        press: (data: string) => key?.(data),
        listener: () => key !== undefined,
        mode: (args: string) => commands.get("mode").handler(args, ctx),
        present: () => tool.execute("1", { plan: "x", steps: STEPS }, undefined, undefined, ctx),
        tool: () => tool,
    };
}

test("shift+tab goes through the three modes and shows it below the chat", () => {
    const m = prepare();
    assert.match(m.indicator()!, /auto.* · shift\+tab/);
    const seenItems = [1, 2, 3].map(() => {
        assert.deepEqual(m.press(SHIFT_TAB), { consume: true });
        assert.ok(m.indicator()!.includes(currentMode()));
        return currentMode();
    });
    assert.deepEqual(seenItems, ["plan", "manual", "auto"]);
    // Tab, shift+↑ and shift+tab on releasing it.
    for (const another of ["\t", "\x1b[1;2A", "\x1b[9;2:3u"]) {
        assert.equal(m.press(another), undefined);
    }
    assert.equal(currentMode(), "auto");
});

test("with a menu in front the key is its own, and outside the interface it is not read", () => {
    const m = prepare();
    m.status.focus = { render: () => [] };
    assert.equal(m.press(SHIFT_TAB), undefined);
    assert.equal(currentMode(), "auto");
    const without = prepare({ mode: "print" });
    assert.equal(without.listener(), false);
    assert.equal(without.indicator(), undefined);
});

test("each session starts in auto and without the plan tool", () => {
    const m = prepare({ activeOnes: ["read", PLAN_TOOL] });
    assert.deepEqual(m.status.activeOnes, ["read"]);
    setMode("manual");
    m.start();
    assert.equal(currentMode(), "auto");
    // Except the one the move to a worktree carries, once.
    carryMode("manual");
    m.start();
    assert.equal(currentMode(), "manual");
    m.start();
    assert.equal(currentMode(), "auto");
});

test("the plan tool is only active in plan", async () => {
    const m = prepare();
    await m.mode("plan");
    assert.deepEqual(m.status.activeOnes, ["read", "edit", PLAN_TOOL]);
    await m.mode("plan");
    assert.deepEqual(m.status.activeOnes, ["read", "edit", PLAN_TOOL]);
    await m.mode("AUTO ");
    assert.deepEqual(m.status.activeOnes, ["read", "edit"]);
    assert.equal(currentMode(), "auto");
    assert.equal(m.tool().defaultActive, false);
});

test("another extension can put the session in plan mode", () => {
    const m = prepare();
    m.askForPlan();
    assert.equal(currentMode(), "plan");
    assert.deepEqual(m.status.activeOnes, ["read", "edit", PLAN_TOOL]);
    assert.match(m.indicator()!, /plan/);
});

test("/mode without a name asks, and with an unknown one warns", async () => {
    const m = prepare();
    await m.mode("");
    assert.equal(currentMode(), "auto");
    m.status.reply = texts().modes.plan;
    await m.mode("");
    assert.equal(currentMode(), "plan");
    assert.equal(m.questions[0]!.length, 3);
    await m.mode("other");
    assert.equal(currentMode(), "plan");
    assert.match(m.notices[0]!, /other/);
    const complete = m.commands.get("mode").getArgumentCompletions;
    assert.deepEqual(complete("a").map((o: any) => o.value), ["auto"]);
    assert.equal(complete("auto"), null);
});

test("on approving a plan it changes mode and the agent goes on", async () => {
    for (const mode of ["manual", "auto"] as const) {
        const m = prepare();
        await m.mode("plan");
        m.status.reply = texts().plan[mode];
        const { content, details, terminate } = await m.present();
        assert.equal(currentMode(), mode);
        assert.deepEqual(m.status.activeOnes, ["read", "edit"]);
        assert.deepEqual(details, { approved: mode, steps: STEPS });
        assert.deepEqual(m.emitted, [[PLAN_EVENT, { steps: STEPS }]]);
        assert.equal(terminate, undefined);
        assert.match(content[0].text, new RegExp(`approved.*${mode} mode is on`));
    }
});

test("closing the question stays in plan and the agent stops", async () => {
    const m = prepare();
    await m.mode("plan");
    const { terminate, content, details } = await m.present();
    assert.equal(terminate, true);
    assert.match(content[0].text, /did not approve.*wait/);
    assert.deepEqual([details, m.emitted, currentMode()], [{}, [], "plan"]);
});

test("what to improve goes to the model, which presents the plan again", async () => {
    for (const mode of ["tui", "rpc"]) {
        const m = prepare({ mode });
        await m.mode("plan");
        // Without qode's view, the last option opens a box to write in.
        m.status.reply = mode === "tui" ? "add tests" : texts().plan.improve;
        m.status.written = " add tests ";
        const { terminate, content, details } = await m.present();
        assert.equal(terminate, undefined);
        assert.match(content[0].text, /asks for these changes:\n\nadd tests\n[^]*present it again with present_plan/);
        assert.deepEqual(details, { changes: "add tests" });
        assert.equal(currentMode(), "plan");
    }
});

test("outside plan mode it does not ask for the plan", async () => {
    const m = prepare();
    const { terminate } = await m.present();
    assert.equal(terminate, undefined);
    assert.equal(m.questions.length, 0);
});

test("the options are told apart in each language and the command is translated", () => {
    const m = prepare();
    const descriptions = LANGUAGES.map((language) => {
        setLanguage(language);
        const { modes: names, plan } = texts();
        assert.equal(new Set(Object.values(names)).size, 3);
        assert.equal(new Set([plan.manual, plan.auto, plan.improve]).size, 3);
        m.changeLanguage();
        return m.commands.get("mode").description;
    });
    assert.equal(new Set(descriptions).size, LANGUAGES.length);
});
