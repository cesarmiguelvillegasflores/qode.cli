import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ACTIVITY_EVENT } from "../../src/shared/activity.ts";
import { LANGUAGE_EVENT, setLanguage } from "../../src/shared/language.ts";
import { activity } from "../../src/extensions/activity/index.ts";
import { MINIMUM } from "../../src/extensions/activity/tracking.ts";

function prepare(mode = "tui") {
    const handlers = new Map<string, Function>();
    const subscribers = new Map<string, Function>();
    const messages: (string | undefined)[] = [];
    const notices: unknown[] = [];
    activity({
        on: (name: string, f: Function) => void handlers.set(name, f),
        events: {
            on: (name: string, f: Function) => void subscribers.set(name, f),
            emit: (name: string, data: any) => void (name === ACTIVITY_EVENT && notices.push(data.activity)),
        },
    } as unknown as ExtensionAPI);
    const callIt = (name: string, data: object = {}) =>
        handlers.get(name)!(data, { mode, ui: { setWorkingMessage: (m?: string) => void messages.push(m) } });
    callIt("session_start");
    return { callIt, messages, notices, emitNotice: (name: string) => subscribers.get(name)!() };
}

test("writes the status in qode's language and changes it with it", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    t.after(() => setLanguage("en"));
    setLanguage("en");
    const p = prepare();
    p.callIt("agent_start");
    setLanguage("es");
    p.emitNotice(LANGUAGE_EVENT);
    p.callIt("agent_end");
    assert.deepEqual(p.messages, ["Thinking", "Pensando", undefined]);
    assert.deepEqual(p.notices, ["thinking", undefined]);
});

test("recognizes the tool the model is writing", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const p = prepare();
    p.callIt("agent_start");
    t.mock.timers.tick(MINIMUM);
    const write = (type: string, name: string) =>
        p.callIt("message_update", {
            assistantMessageEvent: { type, contentIndex: 0, partial: { content: [{ type: "toolCall", name }] } },
        });
    write("toolcall_start", "");
    assert.deepEqual(p.notices, ["thinking"]);
    write("toolcall_delta", "edit");
    assert.deepEqual(p.notices, ["thinking", "building"]);
    p.callIt("session_shutdown");
    // The closed session's context is no longer used.
    assert.deepEqual(p.messages, ["Thinking", "Building"]);
});
