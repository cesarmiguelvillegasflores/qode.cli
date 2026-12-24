import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { razonamiento } from "../../src/extensiones/razonamiento/index.ts";

const ARRIBA = "\x1b[1;2A";
const ABAJO = "\x1b[1;2B";

function preparar(modelo: object | undefined, mode = "tui") {
    let empezar: Function = () => {};
    let tecla: Function | undefined;
    let nivel = "medium";
    const avisos: string[] = [];
    const editor = { actionHandlers: new Map(), getText: () => "", setText() {}, onSubmit() {} };
    const estado = { foco: editor as unknown };
    const tui = { getFocusedComponent: () => estado.foco };
    razonamiento({
        on: (_evento: string, f: Function) => (empezar = f),
        getThinkingLevel: () => nivel,
        setThinkingLevel: (nuevo: string) => (nivel = nuevo),
    } as unknown as ExtensionAPI);
    empezar({}, {
        mode,
        model: modelo,
        ui: {
            notify: (texto: string) => avisos.push(texto),
            onTerminalInput: (f: Function) => (tecla = f),
            custom: (crear: Function) => void crear(tui, {}, undefined, () => {}),
        },
    });
    return { estado, avisos, nivel: () => nivel, pulsar: (d: string) => tecla?.(d), escucha: () => tecla !== undefined };
}

test("shift+↑ sube el nivel y shift+↓ lo baja; las demás teclas siguen su camino", () => {
    const t = preparar({ id: "m", reasoning: true });
    assert.deepEqual(t.pulsar(ARRIBA), { consume: true });
    assert.equal(t.nivel(), "high");
    assert.deepEqual(t.pulsar(ABAJO), { consume: true });
    assert.deepEqual(t.pulsar(ABAJO), { consume: true });
    assert.equal(t.nivel(), "low");
    // ↑, ↓, ctrl+shift+↑, shift+tab y shift+↑ al soltarla.
    for (const otra of ["\x1b[A", "\x1b[B", "\x1b[1;6A", "\x1b[Z", "\x1b[1;2:3A"]) {
        assert.equal(t.pulsar(otra), undefined);
    }
    assert.equal(t.nivel(), "low");
    assert.deepEqual(t.avisos, []);
});

test("dice por qué no cambia si el modelo no razona o no hay modelo", () => {
    const fijo = preparar({ id: "simple", reasoning: false });
    assert.deepEqual(fijo.pulsar(ARRIBA), { consume: true });
    assert.match(fijo.avisos[0]!, /^simple doesn't let you choose/);
    assert.equal(fijo.nivel(), "medium");
    const sin = preparar(undefined);
    sin.pulsar(ABAJO);
    assert.match(sin.avisos[0]!, /\/login/);
});

test("no hace nada con un menú delante ni fuera de la interfaz", () => {
    const t = preparar({ id: "m", reasoning: true });
    t.estado.foco = { render: () => [] };
    assert.equal(t.pulsar(ARRIBA), undefined);
    assert.equal(t.nivel(), "medium");
    assert.equal(preparar({ id: "m", reasoning: true }, "print").escucha(), false);
});
