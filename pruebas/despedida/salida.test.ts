import assert from "node:assert/strict";
import { test } from "node:test";
import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { cerrarSinConversacion } from "../../src/extensiones/despedida/salida.ts";

test("por defecto Pi no vuelca la conversación, salvo que se elija", () => {
    assert.equal(SettingsManager.inMemory().getFullscreenExitOutput(), "transcript");
    cerrarSinConversacion();
    assert.equal(SettingsManager.inMemory().getFullscreenExitOutput(), "resume-hint");
    const elegido = SettingsManager.inMemory({ fullscreenExitOutput: "transcript" });
    assert.equal(elegido.getFullscreenExitOutput(), "transcript");
    elegido.setFullscreenExitOutput("resume-hint");
    assert.equal(elegido.getFullscreenExitOutput(), "resume-hint");
});
