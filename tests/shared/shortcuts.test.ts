import assert from "node:assert/strict";
import { test } from "node:test";
import { KeybindingsManager } from "@earendil-works/pi-tui";
import type { KeybindingsConfig } from "@earendil-works/pi-tui";
import { TECLAS_RAZONAMIENTO, liberarTeclas } from "../../src/shared/shortcuts.ts";

const ACCION = "app.model.cycleForward";
const NIVEL = "app.thinking.cycle";
const BORRAR = "tui.editor.deleteToLineEnd";

function teclas(usuario: KeybindingsConfig = {}) {
    return new KeybindingsManager({ [ACCION]: { defaultKeys: "ctrl+p" }, [BORRAR]: { defaultKeys: "ctrl+k" }, [NIVEL]: { defaultKeys: "shift+tab" } }, usuario);
}

test("quita ctrl+p del cambio de modelo y ctrl+k de borrar la línea", () => {
    const t = teclas();
    liberarTeclas(t);
    assert.deepEqual(t.getKeys(ACCION), []);
    assert.deepEqual(t.getKeys(BORRAR), []);
});

test("cambia shift+tab por las teclas del razonamiento, una sola vez", () => {
    const t = teclas();
    liberarTeclas(t);
    liberarTeclas(t);
    assert.deepEqual(t.getKeys(NIVEL), TECLAS_RAZONAMIENTO);
    const propia = teclas({ [NIVEL]: ["alt+t", "shift+tab"] } as KeybindingsConfig);
    liberarTeclas(propia);
    assert.deepEqual(propia.getKeys(NIVEL), ["alt+t", ...TECLAS_RAZONAMIENTO]);
});

test("conserva las otras teclas del usuario y sus demás ajustes", () => {
    const t = teclas({ [ACCION]: ["ctrl+p", "alt+m"], "tui.input.submit": "enter" });
    liberarTeclas(t);
    assert.deepEqual(t.getKeys(ACCION), ["alt+m"]);
    assert.equal(t.getUserBindings()["tui.input.submit"], "enter");
});

test("no toca una configuración sin esas teclas", () => {
    const usuario = { [ACCION]: "alt+m", [BORRAR]: "alt+k", [NIVEL]: "alt+t" };
    const t = teclas(usuario as KeybindingsConfig);
    liberarTeclas(t);
    assert.deepEqual(t.getUserBindings(), usuario);
});
