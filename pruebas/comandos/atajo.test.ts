import assert from "node:assert/strict";
import { test } from "node:test";
import { KeybindingsManager } from "@earendil-works/pi-tui";
import type { KeybindingsConfig } from "@earendil-works/pi-tui";
import { liberarAtajo } from "../../src/extensiones/comandos/atajo.ts";

const ACCION = "app.model.cycleForward";

function teclas(usuario: KeybindingsConfig = {}) {
    return new KeybindingsManager({ [ACCION]: { defaultKeys: "ctrl+p" } }, usuario);
}

test("quita ctrl+p del cambio de modelo", () => {
    const t = teclas();
    liberarAtajo(t);
    assert.deepEqual(t.getKeys(ACCION), []);
});

test("conserva las otras teclas del usuario y sus demás ajustes", () => {
    const t = teclas({ [ACCION]: ["ctrl+p", "alt+m"], "tui.input.submit": "enter" });
    liberarAtajo(t);
    assert.deepEqual(t.getKeys(ACCION), ["alt+m"]);
    assert.equal(t.getUserBindings()["tui.input.submit"], "enter");
});

test("no toca una configuración sin ctrl+p", () => {
    const t = teclas({ [ACCION]: "alt+m" });
    liberarAtajo(t);
    assert.deepEqual(t.getUserBindings(), { [ACCION]: "alt+m" });
});
