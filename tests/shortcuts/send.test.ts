import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { atenderComando } from "../../src/extensions/shortcuts/send.ts";

function preparar() {
    const enviados: string[] = [];
    let atendidos = 0;
    const dePi = (texto: string) => void enviados.push(texto);
    const crear = () => ({ onSubmit: dePi, setText() {} }) as unknown as EditorComponent;
    const envio = atenderComando("/hotkeys", () => atendidos++);
    return { enviados, atendidos: () => atendidos, dePi, crear, envio };
}

test("atiende el comando y deja pasar lo demás", () => {
    const t = preparar();
    const editor = t.crear();
    t.envio.vigilar(editor);
    t.envio.vigilar(editor);
    editor.onSubmit!(" /hotkeys ");
    editor.onSubmit!("/hotkeys de Pi");
    editor.onSubmit!("hola");
    assert.equal(t.atendidos(), 1);
    assert.deepEqual(t.enviados, ["/hotkeys de Pi", "hola"]);
});

test("al deshacer, cada editor recupera el envío de Pi, también el copiado", () => {
    const t = preparar();
    const editor = t.crear();
    t.envio.vigilar(editor);
    const otro = t.crear();
    otro.onSubmit = editor.onSubmit!;
    t.envio.vigilar(otro);
    t.envio.deshacer();
    assert.equal(editor.onSubmit, t.dePi);
    assert.equal(otro.onSubmit, t.dePi);
});

test("vuelve a atenderlo si Pi cambia el envío", () => {
    const t = preparar();
    const editor = t.crear();
    t.envio.vigilar(editor);
    editor.onSubmit = t.dePi;
    t.envio.vigilar(editor);
    editor.onSubmit!("/hotkeys");
    assert.equal(t.atendidos(), 1);
});
