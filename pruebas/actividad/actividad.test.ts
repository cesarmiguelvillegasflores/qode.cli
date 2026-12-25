import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_ACTIVIDAD } from "../../src/comun/actividad.ts";
import { EVENTO_IDIOMA, ponerIdioma } from "../../src/comun/idioma.ts";
import { actividad } from "../../src/extensiones/actividad/index.ts";
import { MINIMO } from "../../src/extensiones/actividad/seguimiento.ts";

function preparar(mode = "tui") {
    const manejadores = new Map<string, Function>();
    const oyentes = new Map<string, Function>();
    const mensajes: (string | undefined)[] = [];
    const avisos: unknown[] = [];
    actividad({
        on: (nombre: string, f: Function) => void manejadores.set(nombre, f),
        events: {
            on: (nombre: string, f: Function) => void oyentes.set(nombre, f),
            emit: (nombre: string, datos: any) => void (nombre === EVENTO_ACTIVIDAD && avisos.push(datos.actividad)),
        },
    } as unknown as ExtensionAPI);
    const llamar = (nombre: string, datos: object = {}) =>
        manejadores.get(nombre)!(datos, { mode, ui: { setWorkingMessage: (m?: string) => void mensajes.push(m) } });
    llamar("session_start");
    return { llamar, mensajes, avisos, emitir: (nombre: string) => oyentes.get(nombre)!() };
}

test("escribe el estado en el idioma de qode y lo cambia con él", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    t.after(() => ponerIdioma("en"));
    ponerIdioma("en");
    const p = preparar();
    p.llamar("agent_start");
    ponerIdioma("es");
    p.emitir(EVENTO_IDIOMA);
    p.llamar("agent_end");
    assert.deepEqual(p.mensajes, ["Thinking", "Pensando", undefined]);
    assert.deepEqual(p.avisos, ["pensando", undefined]);
});

test("reconoce la herramienta que el modelo está escribiendo", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const p = preparar();
    p.llamar("agent_start");
    t.mock.timers.tick(MINIMO);
    const escribir = (type: string, name: string) =>
        p.llamar("message_update", {
            assistantMessageEvent: { type, contentIndex: 0, partial: { content: [{ type: "toolCall", name }] } },
        });
    escribir("toolcall_start", "");
    assert.deepEqual(p.avisos, ["pensando"]);
    escribir("toolcall_delta", "edit");
    assert.deepEqual(p.avisos, ["pensando", "construyendo"]);
    p.llamar("session_shutdown");
    // El contexto de la sesión cerrada ya no se usa.
    assert.deepEqual(p.mensajes, ["Thinking", "Building"]);
});
