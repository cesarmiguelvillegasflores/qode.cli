import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { readActivity } from "../../src/extensions/farewell/data.ts";

const message = (message: object) => ({ type: "message", message });
const how = (entries: object[]) => entries as unknown as SessionEntry[];

const CONVERSATION = how([
    { type: "model_change" },
    message({ role: "user", content: [{ type: "image" }] }),
    message({ role: "user", content: [{ type: "text", text: "Arregla\n  el login" }] }),
    message({
        role: "assistant",
        content: [{ type: "text", text: "Voy" }, { type: "toolCall" }, { type: "toolCall" }],
        usage: { input: 10, cacheRead: 90, output: 7, cost: { total: 0.5 } },
    }),
    message({ role: "toolResult", content: [] }),
    message({ role: "user", content: "gracias" }),
]);

test("cuenta los mensajes, las herramientas y el consumo", () => {
    assert.deepEqual(readActivity(CONVERSATION, undefined), {
        title: "Arregla el login",
        messages: 3,
        tools: 2,
        consumption: { cost: 0.5, entry: 100, output: 7 },
    });
});

test("el nombre de la sesión va antes que el primer mensaje", () => {
    assert.equal(readActivity(CONVERSATION, "Login")?.title, "Login");
});

test("sin conversación no hay resumen, aunque haya otras entradas", () => {
    assert.equal(readActivity([], undefined), undefined);
    assert.equal(readActivity(how([{ type: "model_change" }]), "Login"), undefined);
});
