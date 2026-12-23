import assert from "node:assert/strict";
import { test } from "node:test";
import { TuiAltScreen, TuiMainScreen, matchesKey } from "@earendil-works/pi-tui";
import type { EditorComponent, KeyId, KeybindingsManager, TUI } from "@earendil-works/pi-tui";
import { leerAtajos } from "../../src/extensiones/atajos/catalogo.ts";
import { ejecutar, secuenciaDe } from "../../src/extensiones/atajos/ejecutar.ts";

const { KeybindingsManager: TeclasDePi } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

test("Pi reconoce la secuencia de cada tecla de sus atajos", () => {
    const dePi: KeybindingsManager = new TeclasDePi();
    const teclas = leerAtajos((accion) => dePi.getKeys(accion as never), true)
        .filter(({ escribe }) => escribe === undefined)
        .flatMap((atajo) => atajo.teclas);
    const mas = ["ctrl++", "super+f12", "f3", "alt+space", "shift+insert", "ctrl+shift+a", "esc"];
    for (const tecla of [...teclas, ...mas]) {
        assert.ok(matchesKey(secuenciaDe(tecla)!, tecla as KeyId), tecla);
    }
    assert.equal(secuenciaDe("clear"), undefined);
});

test("las dos TUI de Pi tienen el método por el que entran las teclas", () => {
    for (const { prototype } of [TuiAltScreen, TuiMainScreen]) {
        assert.equal(typeof (prototype as any).handleTerminalInput, "function");
    }
});

function preparar(texto: string) {
    const pulsadas: string[] = [];
    const tui = { handleTerminalInput: (d: string) => pulsadas.push(d), requestRender() {} };
    const editor = { getText: () => texto, setText: (nuevo: string) => (texto = nuevo) };
    return {
        pulsadas,
        texto: () => texto,
        ejecutar: (atajo: { teclas: string[]; escribe?: string }) =>
            ejecutar(
                { grupo: "", titulo: "", ...atajo },
                tui as unknown as TUI,
                editor as unknown as EditorComponent,
            ),
    };
}

test("pulsa la primera tecla del atajo", () => {
    const t = preparar("hola");
    t.ejecutar({ teclas: ["ctrl+l", "f2"] });
    assert.deepEqual(t.pulsadas, ["\x1b[108;5u"]);
    assert.equal(t.texto(), "hola");
});

test("los que empiezan el mensaje se teclean, o van delante del borrador", () => {
    const vacio = preparar("");
    vacio.ejecutar({ teclas: ["!!"], escribe: "!!" });
    assert.deepEqual(vacio.pulsadas, ["!", "!"]);
    const conTexto = preparar("ls");
    conTexto.ejecutar({ teclas: ["!"], escribe: "!" });
    assert.equal(conTexto.texto(), "!ls");
    assert.deepEqual(conTexto.pulsadas, []);
});
