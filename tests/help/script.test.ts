import assert from "node:assert/strict";
import { test } from "node:test";
import { History } from "../../src/extensions/help/state.ts";
import type { State, Screen } from "../../src/extensions/help/state.ts";
import { Script } from "../../src/extensions/help/script.ts";
import type { LessonStep } from "../../src/extensions/help/lessons.ts";

const say = (text: string) => () => text;

function status(screen: Screen = "chat", history = new History(), chat = ""): State {
    return { screen, chat, working: false, mode: "manual", history };
}

// Like the provider lesson.
const STEPS: LessonStep[] = [
    { text: say("what") },
    { text: say("login"), done: (e) => e.history.saw("login") },
    { text: say("en login"), done: (e) => e.screen !== "login", onScreens: ["login"] },
    { text: say("secrets") },
];

const says = (script: Script) => script.step?.text({} as never, status());

test("the history knows what was seen, what was sent and what the agent replied afterwards", () => {
    const h = new History();
    assert.equal(h.saw("login"), false);
    h.append({ kind: "screen", screen: "login" });
    h.append({ kind: "reply" });
    h.append({ kind: "sending", text: " /skill:pdf doit" });
    assert.equal(h.saw("login"), true);
    assert.equal(h.sending(), true);
    assert.equal(h.sending("/skill:"), true);
    assert.equal(h.sending("/mcp"), false);
    // The reply was before the send.
    assert.equal(h.replyAfterSend("/skill:"), false);
    h.append({ kind: "reply" });
    assert.equal(h.replyAfterSend("/skill:"), true);
    assert.equal(h.happened("model"), false);
});

test("explaining steps go on with Enter and doing ones, with what happens", () => {
    const h = new History();
    const script = new Script(STEPS);
    assert.equal(script.advance(status("chat", h)), false);
    assert.equal(script.isManual, true);
    script.follow();
    assert.equal(says(script), "login");
    // Enter does not end a doing step.
    script.follow();
    assert.equal(says(script), "login");
    // Opens /login: the step is done and null comments on the list while it is seen.
    h.append({ kind: "screen", screen: "login" });
    script.advance(status("login", h));
    assert.equal(says(script), "en login");
    // On closing it, goes on.
    script.advance(status("chat", h));
    assert.equal(says(script), "secrets");
});

test("if the user gets ahead, null catches up", () => {
    const h = new History();
    const script = new Script(STEPS);
    // Opened and closed /login while null was still explaining.
    h.append({ kind: "screen", screen: "login" });
    script.advance(status("chat", h));
    assert.equal(says(script), "what");
    script.follow();
    script.advance(status("chat", h));
    assert.equal(says(script), "secrets");
});

test("back returns to the previous explaining step; → skips any", () => {
    const h = new History();
    const script = new Script(STEPS);
    script.follow();
    script.skip();
    assert.equal(says(script), "en login");
    script.back();
    assert.equal(says(script), "what");
    script.skip();
    script.skip();
    script.skip();
    script.skip();
    assert.equal(script.ended, true);
    script.skip();
    assert.equal(script.num, 4);
    script.advance(status("chat", h));
    assert.equal(script.ended, true);
});
