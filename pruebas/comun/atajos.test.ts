import assert from "node:assert/strict";
import { test } from "node:test";
import { KeybindingsManager } from "@earendil-works/pi-tui";
import type { KeybindingsConfig } from "@earendil-works/pi-tui";
import { liberarTeclas } from "../../src/comun/atajos.ts";

const ACCION = "app.model.cycleForward";
const BORRAR = "tui.editor.deleteToLineEnd";

function teclas(usuario: KeybindingsConfig = {}) {
    return new KeybindingsManager({ [ACCION]: { defaultKeys: "ctrl+p" }, [BORRAR]: { defaultKeys: "ctrl+k" } }, usuario);
}

test("quita ctrl+p del cambio de modelo y ctrl+k de borrar la línea", () => {
    const t = teclas();
    liberarTeclas(t);
    assert.deepEqual(t.getKeys(ACCION), []);
    assert.deepEqual(t.getKeys(BORRAR), []);
});

test("conserva las otras teclas del usuario y sus demás ajustes", () => {
    const t = teclas({ [ACCION]: ["ctrl+p", "alt+m"], "tui.input.submit": "enter" });
    liberarTeclas(t);
    assert.deepEqual(t.getKeys(ACCION), ["alt+m"]);
    assert.equal(t.getUserBindings()["tui.input.submit"], "enter");
});

test("no toca una configuración sin esas teclas", () => {
    const usuario = { [ACCION]: "alt+m", [BORRAR]: "alt+k" };
    const t = teclas(usuario as KeybindingsConfig);
    liberarTeclas(t);
    assert.deepEqual(t.getUserBindings(), usuario);
});
