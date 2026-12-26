import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT, LANGUAGES, setLanguage } from "../../src/shared/language.ts";
import { MODE_STATUS, PLAN_TOOL, carryMode, currentMode, setMode } from "../../src/shared/mode.ts";
import { PLAN_EVENT } from "../../src/shared/tasks.ts";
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
    const status = { focus: editor as unknown, activeOnes, reply: undefined as string | undefined };
    const statuses = new Map<string, string>();
    const notices: string[] = [];
    const emitted: [string, unknown][] = [];
    const questions: string[][] = [];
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
            theme: { fg: (color: string, text: string) => `<${color}>${text}` },
            setStatus: (settingKey: string, text: string) => statuses.set(settingKey, text),
            notify: (text: string) => notices.push(text),
            onTerminalInput: (f: Function) => (key = f),
            custom: (create: Function) =>
                void create({ getFocusedComponent: () => status.focus }, {}, undefined, () => {}),
            select: async (_title: string, options: string[]) => {
                questions.push(options);
                return status.reply;
            },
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
    assert.match(m.indicator()!, /manual.* · shift\+tab/);
    const seenItems = [1, 2, 3].map(() => {
        assert.deepEqual(m.press(SHIFT_TAB), { consume: true });
        assert.ok(m.indicator()!.includes(currentMode()));
        return currentMode();
    });
    assert.deepEqual(seenItems, ["auto", "plan", "manual"]);
    // Tab, shift+↑ and shift+tab on releasing it.
    for (const another of ["\t", "\x1b[1;2A", "\x1b[9;2:3u"]) {
        assert.equal(m.press(another), undefined);
    }
    assert.equal(currentMode(), "manual");
});

test("with a menu in front the key is its own, and outside the interface it is not read", () => {
    const m = prepare();
    m.status.focus = { render: () => [] };
    assert.equal(m.press(SHIFT_TAB), undefined);
    assert.equal(currentMode(), "manual");
    const without = prepare({ mode: "print" });
    assert.equal(without.listener(), false);
    assert.equal(without.indicator(), undefined);
});

test("each session starts in manual and without the plan tool", () => {
    const m = prepare({ activeOnes: ["read", PLAN_TOOL] });
    assert.deepEqual(m.status.activeOnes, ["read"]);
    setMode("auto");
    m.start();
    assert.equal(currentMode(), "manual");
    // Except the one the move to a worktree carries, once.
    carryMode("auto");
    m.start();
    assert.equal(currentMode(), "auto");
    m.start();
    assert.equal(currentMode(), "manual");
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

test("/mode without a name asks, and with an unknown one warns", async () => {
    const m = prepare();
    await m.mode("");
    assert.equal(currentMode(), "manual");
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

test("without approving it stays in plan and the agent stops", async () => {
    for (const reply of [undefined, texts().plan.follow]) {
        const m = prepare();
        await m.mode("plan");
        m.status.reply = reply;
        const { terminate, content } = await m.present();
        assert.equal(terminate, true);
        assert.match(content[0].text, /did not approve/);
        assert.deepEqual(m.emitted, []);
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
        assert.equal(new Set([plan.manual, plan.auto, plan.follow]).size, 3);
        m.changeLanguage();
        return m.commands.get("mode").description;
    });
    assert.equal(new Set(descriptions).size, LANGUAGES.length);
});
