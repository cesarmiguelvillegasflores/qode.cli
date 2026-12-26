import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { ExtensionEditorComponent, InteractiveMode } from "@earendil-works/pi-coding-agent";
import { escribirSinVolcar } from "../../src/extensiones/editor/escribir.ts";

const OPCIONES = { skip: process.platform === "win32" };

function preparar(t: TestContext, nombre: string, guion: string) {
    // Si Pi le cambia el nombre, el reemplazo no serviría de nada.
    for (const { prototype } of [InteractiveMode, ExtensionEditorComponent]) {
        assert.equal(typeof (prototype as any).handleOpenExternalEditor, "function");
    }
    escribirSinVolcar();
    const dir = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const programa = join(dir, nombre);
    writeFileSync(programa, `#!/bin/sh\n${guion}\n`);
    chmodSync(programa, 0o755);
    const hecho: unknown[] = [];
    const estado = { texto: "hola", dicho: "" };
    const chat = {
        ui: {
            mode: "fullscreen",
            stop: (opciones: unknown) => hecho.push(opciones),
            start: () => hecho.push("seguir"),
            requestRender() {},
            terminal: { write: (texto: string) => hecho.push(texto) },
        },
        editor: { getText: () => estado.texto, setText: (texto: string) => (estado.texto = texto) },
        settingsManager: { getExternalEditorCommand: () => programa },
        showStatus: (texto: string) => (estado.dicho = texto),
    };
    return { hecho, estado, abrir: () => (InteractiveMode.prototype as any).handleOpenExternalEditor.call(chat) };
}

test("ctrl+g abre el editor sin dejar nada en la terminal", OPCIONES, async (t) => {
    const p = preparar(t, "nvim", 'echo " y adiós" >> "$1"');
    await p.abrir();
    assert.equal(p.estado.texto, "hola y adiós");
    assert.deepEqual(p.hecho, [{ preserveScreen: true }, "seguir"]);
});

test("con uno de ventana dice a qué se espera, en otra pantalla", OPCIONES, async (t) => {
    const p = preparar(t, "code", "exit 0");
    await p.abrir();
    assert.equal(p.estado.texto, "hola");
    assert.match(String(p.hecho[1]), /^\x1b\[\?1049h.*VS Code/);
    assert.equal(p.hecho[2], "\x1b[?1049l");
});

test("si el editor falla, conserva el mensaje y lo dice", OPCIONES, async (t) => {
    const p = preparar(t, "nvim", 'echo otro > "$1"; exit 3');
    await p.abrir();
    assert.equal(p.estado.texto, "hola");
    assert.match(p.estado.dicho, /vim.*\(3\)/i);
});
