import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { costoDeSesion } from "../../src/extensiones/barra/costo.ts";

const uso = (total: number) => ({ cost: { total } });

test("suma respuestas, herramientas con uso propio y entradas de uso", () => {
    const entradas = [
        { type: "message", message: { role: "user", content: "hola" } },
        { type: "message", message: { role: "assistant", usage: uso(0.25) } },
        { type: "message", message: { role: "toolResult", usage: uso(0.1) } },
        { type: "message", message: { role: "toolResult" } },
        { type: "usage", kind: "cache_warm", usage: uso(0.05) },
        { type: "label", label: "x" },
    ] as unknown as SessionEntry[];
    assert.equal(Number(costoDeSesion(entradas).toFixed(6)), 0.4);
});

test("una sesión vacía no cuesta nada", () => {
    assert.equal(costoDeSesion([]), 0);
});
