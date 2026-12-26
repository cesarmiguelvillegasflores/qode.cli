import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { consumoDeSesion } from "../../src/shared/consumption.ts";

const uso = (total: number, tokens = {}) => ({ cost: { total }, ...tokens });

test("suma respuestas, herramientas, resúmenes y entradas de uso", () => {
    const entradas = [
        { type: "message", message: { role: "user", content: "hola" } },
        { type: "message", message: { role: "assistant", usage: uso(0.25, { input: 10, cacheRead: 200, cacheWrite: 30, output: 5 }) } },
        { type: "message", message: { role: "toolResult", usage: uso(0.1, { input: 1, output: 2 }) } },
        { type: "message", message: { role: "toolResult" } },
        { type: "usage", kind: "cache_warm", usage: uso(0.05) },
        { type: "compaction", usage: uso(0.2, { input: 100, output: 20 }) },
        { type: "compaction" },
        { type: "branch_summary", usage: uso(0.3) },
        { type: "label", label: "x" },
    ] as unknown as SessionEntry[];
    const { costo, entrada, salida } = consumoDeSesion(entradas);
    assert.equal(Number(costo.toFixed(6)), 0.9);
    assert.equal(entrada, 341);
    assert.equal(salida, 27);
});

test("una sesión vacía no cuesta nada", () => {
    assert.deepEqual(consumoDeSesion([]), { costo: 0, entrada: 0, salida: 0 });
});
