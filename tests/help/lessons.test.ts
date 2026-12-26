import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { LANGUAGES, setLanguage } from "../../src/shared/language.ts";
import { History } from "../../src/extensions/help/state.ts";
import type { State, Screen } from "../../src/extensions/help/state.ts";
import { Script } from "../../src/extensions/help/script.ts";
import { createLesson } from "../../src/extensions/help/lessons.ts";
import { reaction } from "../../src/extensions/help/reactions.ts";
import type { Info } from "../../src/extensions/help/lessons.ts";
import { TOPICS } from "../../src/extensions/help/topics.ts";
import { lessonTexts } from "../../src/extensions/help/lesson-texts.ts";

afterEach(() => setLanguage("en"));

const KNOWN_ONES = new Set(["qode", "folder", "model", "reasoning", "editor", "context", "menu", "mode"]);

const withAll: Info = {
    model: "sonnet",
    provider: "anthropic",
    reasons: true,
    skills: ["skill:pdf"],
    templates: ["review"],
    tool: "read",
    keys: { model: "ctrl+l" },
};
const inThe = (screen: Screen): State => ({ screen, chat: "", working: false, mode: "manual", history: new History() });
const chat = inThe("chat");

const withNothing: Info = { reasons: false, skills: [], templates: [], keys: { model: "/model" } };

test("every topic has a lesson, with texts in each language, and ends with the closing", () => {
    for (const language of LANGUAGES) {
        setLanguage(language);
        for (const info of [withAll, withNothing]) {
            for (const { id } of TOPICS) {
                const { steps } = createLesson(id, info);
                assert.ok(steps.length >= 2, id);
                for (const step of steps) {
                    const text = step.text(info, chat);
                    assert.ok(text.length > 10, `${language} ${id}`);
                    assert.doesNotMatch(text, /undefined/, `${language} ${id}`);
                    if (step.zone) {
                        assert.ok(KNOWN_ONES.has(step.zone) || step.zone.startsWith("command:"), step.zone);
                    }
                }
                assert.equal(steps.at(-1)!.text(info, chat), lessonTexts().closing);
            }
        }
    }
});

test("they adapt to what the user has", () => {
    assert.equal(createLesson("skills", withAll).needsModel, true);
    assert.equal(createLesson("skills", withNothing).needsModel, false);
    assert.match(createLesson("skills", withNothing).steps[1]!.text(withNothing, chat), /don't have skills yet/);
    assert.match(createLesson("templates", withAll).steps[1]!.text(withAll, chat), /\/review/);
    assert.match(createLesson("model", withAll).steps[2]!.text(withAll, chat), /Press ctrl\+l/);
    assert.match(createLesson("agent", withAll).steps[3]!.text(withAll, chat), /read tool/);
    assert.equal(createLesson("agent", withNothing).needsModel, true);
    assert.equal(createLesson("model", withNothing).needsModel, false);
});

test("the texts change with what is seen", () => {
    const here = createLesson("skills", withAll).steps[2]!;
    assert.match(here.text(withAll, inThe("commands")), /These are your skills/);
    assert.match(here.text(withAll, chat), /Press Ctrl\+P and type «skill»/);
    const sawMenu = new History();
    sawMenu.append({ kind: "screen", screen: "commands" });
    assert.match(here.text(withAll, { ...chat, history: sawMenu }), /Press Ctrl\+P again/);
    const add = createLesson("mcp", withAll).steps[3]!;
    // Without looking: how to see them. If /mcp opened nothing: there are no servers.
    assert.match(add.text(withAll, chat), /Whenever you want to see your servers, type \/mcp/);
    const noServers = new History();
    noServers.append({ kind: "sending", text: "/mcp" });
    assert.match(add.text(withAll, { ...chat, history: noServers }), /don't have servers yet/);
    const saw = new History();
    saw.append({ kind: "screen", screen: "mcp" });
    assert.doesNotMatch(add.text(withAll, { ...chat, history: saw }), /don't have servers/);
});

test("null comments on the screens the step did not expect", () => {
    const explain = createLesson("model", withAll).steps[0]!;
    assert.equal(reaction(explain, withAll, chat), undefined);
    assert.match(reaction(explain, withAll, inThe("settings"))!, /settings/);
    assert.match(reaction(explain, withAll, inThe("permission"))!, /read needs your permission/);
    // The model list is what the choosing step waits for: it does not comment on it.
    const choose = createLesson("model", withAll).steps[3]!;
    assert.equal(reaction(choose, withAll, inThe("models")), undefined);
    for (const language of LANGUAGES) {
        setLanguage(language);
        for (const screen of ["login", "models", "reasoning", "settings", "sessions", "tree", "mcp", "commands", "shortcuts", "permission", "other"] as const) {
            assert.ok(reaction(explain, withNothing, inThe(screen))!.length > 10, `${language} ${screen}`);
        }
    }
});

test("every known command says which screen it opens", async () => {
    const { commandScreen } = await import("../../src/extensions/help/screen.ts");
    assert.equal(commandScreen("/login"), "login");
    assert.equal(commandScreen(" /login anthropic"), "login");
    assert.equal(commandScreen("model"), "models");
    assert.equal(commandScreen("/settings"), "settings");
    assert.equal(commandScreen("/new"), undefined);
    assert.equal(commandScreen("hello"), undefined);
});

test("the tools lesson asks for manual mode and does not promise questions in another", () => {
    const { steps } = createLesson("tools", withAll);
    const manual = steps.find((p) => /another mode/.test(p.text(withAll, chat)))!;
    assert.equal(manual.done!(chat), true);
    assert.equal(manual.done!({ ...chat, mode: "auto" }), false);
    const texts = (mode: State["mode"]) => steps.map((p) => p.text(withAll, { ...chat, mode })).join("\n");
    assert.match(texts("manual"), /that asks you first/);
    for (const mode of ["auto", "plan"] as const) {
        assert.doesNotMatch(texts(mode), /that asks you first|able to say no/);
    }
});

// What null can only say if the user did something.
const ASSUMES_DONE =
    /That's it!|See\?|Look:|answers you now|Up there you have|reading the skill|You kept|stay in control|didn't need to ask|These are your skills|Those are the suggestions|don't have servers yet|Press Ctrl\+P again/;

test("skipping everything, no lesson takes for granted what the user did not do", () => {
    for (const info of [withAll, withNothing]) {
        for (const { id } of TOPICS) {
            const script = new Script(createLesson(id, info).steps);
            const sayings: string[] = [];
            for (let laps = 0; laps < 20 && !script.ended; laps++) {
                script.advance(chat);
                if (script.ended) {
                    break;
                }
                sayings.push(script.step!.text(info, chat));
                script.skip();
            }
            assert.ok(script.ended, id);
            for (const text of sayings) {
                assert.doesNotMatch(text, ASSUMES_DONE, `${id}: ${text}`);
            }
            // Always ends with the closing.
            assert.equal(sayings.at(-1), lessonTexts().closing, id);
        }
    }
});

test("in the agent lesson, without writing anything there is no talk of what it does", () => {
    const steps = createLesson("agent", withAll).steps;
    const script = new Script(steps);
    script.follow();
    script.skip();
    script.advance(chat);
    assert.match(script.step!.text(withAll, chat), /No problem\. Whenever you want/);
    // If they wrote, null comments on how the agent works.
    const withSend = new History();
    withSend.append({ kind: "sending", text: "hello" });
    const other = new Script(steps);
    other.follow();
    other.advance({ ...chat, history: withSend });
    assert.match(other.step!.text(withAll, { ...chat, history: withSend }), /Look:/);
});

test("each lesson's summary tells what really happened", () => {
    const wasChanged = createLesson("model", withAll).steps[4]!;
    const withValue = (...doneItems: Parameters<History["append"]>[0][]) => {
        const history = new History();
        doneItems.forEach((h) => history.append(h));
        return { ...chat, history };
    };
    assert.match(wasChanged.text(withAll, withValue({ kind: "model" })), /sonnet answers you now/);
    assert.match(wasChanged.text(withAll, withValue({ kind: "screen", screen: "models" })), /You kept sonnet/);
    assert.match(wasChanged.text(withAll, chat), /Whenever you want to change it, press ctrl\+l/);
    const end = createLesson("tools", withAll).steps.at(-2)!;
    assert.match(end.text(withAll, withValue({ kind: "screen", screen: "permission" })), /That's how you stay in control/);
    assert.match(end.text(withAll, withValue({ kind: "sending", text: "hello" })), /didn't need to ask/);
    assert.match(end.text(withAll, chat), /In manual mode, when the agent wants to change a file/);
    assert.match(createLesson("reasoning", withNothing).steps[1]!.text(withNothing, chat), /doesn't let you choose/);
});

test("if they write after skipping the step, null tells again what the agent does", () => {
    const steps = createLesson("agent", withAll).steps;
    const script = new Script(steps);
    const history = new History();
    const now = { ...chat, history };
    script.follow();
    script.skip();
    script.advance(now);
    assert.match(script.step!.text(withAll, now), /No problem/);
    history.append({ kind: "sending", text: "hello" });
    script.advance(now);
    assert.match(script.step!.text(withAll, now), /Look:/);
});

test("every footer has one action per part, in both languages", async () => {
    const { ACTIONS } = await import("../../src/extensions/help/classroom.ts");
    for (const language of LANGUAGES) {
        setLanguage(language);
        const t = lessonTexts() as unknown as Record<string, string>;
        for (const [settingKey, actions] of Object.entries(ACTIONS)) {
            assert.equal(t[settingKey]!.split(" · ").length, actions.length, `${language} ${settingKey}`);
        }
    }
});
