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

// Como la lección de proveedor.
const STEPS: LessonStep[] = [
    { text: say("what") },
    { text: say("login"), done: (e) => e.history.saw("login") },
    { text: say("en login"), done: (e) => e.screen !== "login", onScreens: ["login"] },
    { text: say("secrets") },
];

const says = (script: Script) => script.step?.text({} as never, status());

test("el historial sabe qué vio, qué envió y qué respondió el agente después", () => {
    const h = new History();
    assert.equal(h.saw("login"), false);
    h.append({ kind: "screen", screen: "login" });
    h.append({ kind: "reply" });
    h.append({ kind: "sending", text: " /skill:pdf hazlo" });
    assert.equal(h.saw("login"), true);
    assert.equal(h.sending(), true);
    assert.equal(h.sending("/skill:"), true);
    assert.equal(h.sending("/mcp"), false);
    // La respuesta fue antes del envío.
    assert.equal(h.replyAfterSend("/skill:"), false);
    h.append({ kind: "reply" });
    assert.equal(h.replyAfterSend("/skill:"), true);
    assert.equal(h.happened("model"), false);
});

test("los pasos de explicar siguen con Enter y los de hacer, con lo que pasa", () => {
    const h = new History();
    const script = new Script(STEPS);
    assert.equal(script.advance(status("chat", h)), false);
    assert.equal(script.isManual, true);
    script.follow();
    assert.equal(says(script), "login");
    // Enter no termina un paso de hacer.
    script.follow();
    assert.equal(says(script), "login");
    // Abre /login: el paso se cumple y null comenta la lista mientras se ve.
    h.append({ kind: "screen", screen: "login" });
    script.advance(status("login", h));
    assert.equal(says(script), "en login");
    // Al cerrarla, sigue.
    script.advance(status("chat", h));
    assert.equal(says(script), "secrets");
});

test("si el usuario se adelanta, null lo alcanza", () => {
    const h = new History();
    const script = new Script(STEPS);
    // Abrió y cerró /login mientras null aún explicaba.
    h.append({ kind: "screen", screen: "login" });
    script.advance(status("chat", h));
    assert.equal(says(script), "what");
    script.follow();
    script.advance(status("chat", h));
    assert.equal(says(script), "secrets");
});

test("atrás vuelve al paso de explicar anterior; → salta cualquiera", () => {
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
