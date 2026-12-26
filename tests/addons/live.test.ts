import assert from "node:assert/strict";
import { test } from "node:test";
import { createLive } from "../../src/extensions/addons/live.ts";

const configs = (servers: Record<string, Record<string, unknown>>) => new Map(Object.entries(servers));
const never = () => false;

function session() {
    const calls: string[] = [];
    const live = createLive({
        registerMcpServer: (name) => void calls.push(`+${name}`),
        unregisterMcpServer: (name) => void calls.push(`-${name}`),
    });
    return { calls, live };
}

const a = { url: "https://a.test/mcp" };
const b = { url: "https://b.test/mcp" };

test("a server added while open is registered, and taken away when removed or turned off", () => {
    const { calls, live } = session();
    live.start(configs({ a }), true);
    assert.deepEqual(live.sync(configs({ a, b }), never), { loaded: ["b"], stale: false });
    assert.equal(live.has("b"), true);
    // Nothing changed: nothing is done.
    assert.deepEqual(live.sync(configs({ a, b }), never), { loaded: [], stale: false });
    live.sync(configs({ a, b: { ...b, enabled: false } }), never);
    assert.deepEqual(calls, ["+b", "-b"]);
    assert.equal(live.has("b"), false);
});

test("one that did not connect is tried again, and a changed one is registered again", () => {
    const { calls, live } = session();
    live.start(configs({}), true);
    live.sync(configs({ b }), never);
    live.sync(configs({ b }), () => true);
    live.sync(configs({ b: { ...b, headers: { A: "1" } } }), never);
    assert.deepEqual(calls, ["+b", "-b", "+b", "+b"]);
});

test("a change to one the session started with is only seen with /reload", () => {
    const { calls, live } = session();
    live.start(configs({ a }), true);
    assert.equal(live.sync(configs({ a: { ...a, headers: { A: "1" } } }), never).stale, true);
    // Said once.
    assert.equal(live.sync(configs({ a: { ...a, headers: { A: "1" } } }), never).stale, false);
    assert.equal(live.sync(configs({ a: { ...a, headers: { A: "1" } } }), () => true, "a").stale, true);
    assert.equal(live.sync(configs({}), never).stale, true);
    assert.deepEqual(calls, []);
});

test("without MCP in pi, or if pi refuses it, /reload is what is left", () => {
    const { calls, live } = session();
    live.start(configs({}), false);
    assert.deepEqual(live.sync(configs({ b }), never), { loaded: [], stale: true });
    assert.deepEqual(calls, []);
    const refusing = createLive({
        registerMcpServer: () => {
            throw new Error("no");
        },
        unregisterMcpServer: () => {},
    });
    refusing.start(configs({}), true);
    assert.deepEqual(refusing.sync(configs({ b }), never), { loaded: [], stale: true });
});
