import assert from "node:assert/strict";
import { test } from "node:test";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { esEditor } from "../../src/comun/tui.ts";
import { ejecutar, escribir } from "../../src/extensiones/comandos/editor.ts";

function editor(texto: string, alEnviar: (poner: (t: string) => void) => unknown = () => {}) {
    const enviados: string[] = [];
    const e = {
        actionHandlers: new Map(),
        getText: () => texto,
        setText: (nuevo: string) => void (texto = nuevo),
        onSubmit: (enviado: string) => {
            enviados.push(enviado);
            return alEnviar(e.setText);
        },
    };
    return { e: e as unknown as EditorComponent, enviados, texto: () => texto };
}

test("reconoce el editor y no otros componentes", () => {
    assert.ok(esEditor(editor("").e));
    assert.ok(!esEditor(null));
    assert.ok(!esEditor({ onSubmit() {}, render: () => [], invalidate() {} } as Component));
});

test("ejecuta el comando y repone el borrador, aunque falle", async () => {
    const bien = editor("borrador", async (poner) => poner(""));
    await ejecutar(bien.e, "model");
    assert.deepEqual(bien.enviados, ["/model"]);
    assert.equal(bien.texto(), "borrador");

    const mal = editor("borrador", async () => {
        throw new Error("fallo");
    });
    await assert.rejects(ejecutar(mal.e, "model"));
    assert.equal(mal.texto(), "borrador");
});

test("respeta el texto que deja el comando", async () => {
    const { e, texto } = editor("borrador", (poner) => poner("del comando"));
    await ejecutar(e, "tree");
    assert.equal(texto(), "del comando");
});

test("escribe el comando delante del borrador", () => {
    const { e, texto, enviados } = editor("mi sesión");
    escribir(e, "name");
    assert.equal(texto(), "/name mi sesión");
    assert.deepEqual(enviados, []);
});
