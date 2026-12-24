import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { leerActividad } from "../../src/extensiones/despedida/datos.ts";

const mensaje = (message: object) => ({ type: "message", message });
const como = (entradas: object[]) => entradas as unknown as SessionEntry[];

const CONVERSACION = como([
    { type: "model_change" },
    mensaje({ role: "user", content: [{ type: "image" }] }),
    mensaje({ role: "user", content: [{ type: "text", text: "Arregla\n  el login" }] }),
    mensaje({
        role: "assistant",
        content: [{ type: "text", text: "Voy" }, { type: "toolCall" }, { type: "toolCall" }],
        usage: { input: 10, cacheRead: 90, output: 7, cost: { total: 0.5 } },
    }),
    mensaje({ role: "toolResult", content: [] }),
    mensaje({ role: "user", content: "gracias" }),
]);

test("cuenta los mensajes, las herramientas y el consumo", () => {
    assert.deepEqual(leerActividad(CONVERSACION, undefined), {
        titulo: "Arregla el login",
        mensajes: 3,
        herramientas: 2,
        consumo: { costo: 0.5, entrada: 100, salida: 7 },
    });
});

test("el nombre de la sesión va antes que el primer mensaje", () => {
    assert.equal(leerActividad(CONVERSACION, "Login")?.titulo, "Login");
});

test("sin conversación no hay resumen, aunque haya otras entradas", () => {
    assert.equal(leerActividad([], undefined), undefined);
    assert.equal(leerActividad(como([{ type: "model_change" }]), "Login"), undefined);
});
