import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { sessionConsumption } from "../../src/shared/consumption.ts";

const usage = (total: number, tokens = {}) => ({ cost: { total }, ...tokens });

test("suma respuestas, herramientas, resúmenes y entradas de uso", () => {
    const entries = [
        { type: "message", message: { role: "user", content: "hola" } },
        { type: "message", message: { role: "assistant", usage: usage(0.25, { input: 10, cacheRead: 200, cacheWrite: 30, output: 5 }) } },
        { type: "message", message: { role: "toolResult", usage: usage(0.1, { input: 1, output: 2 }) } },
        { type: "message", message: { role: "toolResult" } },
        { type: "usage", kind: "cache_warm", usage: usage(0.05) },
        { type: "compaction", usage: usage(0.2, { input: 100, output: 20 }) },
        { type: "compaction" },
        { type: "branch_summary", usage: usage(0.3) },
        { type: "label", label: "x" },
    ] as unknown as SessionEntry[];
    const { cost, entry, output } = sessionConsumption(entries);
    assert.equal(Number(cost.toFixed(6)), 0.9);
    assert.equal(entry, 341);
    assert.equal(output, 27);
});

test("una sesión vacía no cuesta nada", () => {
    assert.deepEqual(sessionConsumption([]), { cost: 0, entry: 0, output: 0 });
});
