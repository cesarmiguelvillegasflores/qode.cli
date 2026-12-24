import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { despedida } from "../../src/extensiones/despedida/index.ts";

function abrir(mode: string, { parada = true, entradas = [] as object[] } = {}) {
    const manejadores = new Map<string, Function>();
    let escrito = "";
    despedida({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        exec: async () => ({ code: 0, stdout: "rama-de-prueba\n" }),
    } as unknown as ExtensionAPI);

    const tui = {
        stopped: parada,
        children: [],
        terminal: { columns: 100, write: (datos: string) => (escrito += datos) },
    };
    const sessionManager = {
        getEntries: () => entradas,
        getSessionName: () => undefined,
        getSessionFile: () => undefined,
        isPersisted: () => true,
    };
    const ctx = {
        mode,
        cwd: "/proyectos/qode",
        model: { id: "modelo-a", provider: "a", api: "a" },
        sessionManager,
        ui: {
            theme: { fg: (_color: string, texto: string) => texto },
            custom: (crear: Function) => void crear(tui, {}, {}, () => {}),
        },
    };
    return {
        emitir: (evento: string, datos: object = {}) => manejadores.get(evento)?.(datos, ctx),
        escrito: () => escrito,
        sessionManager,
    };
}

const MENSAJE = { type: "message", message: { role: "user", content: "hola null" } };

test("al cerrar escribe el resumen y calla el comando de Pi", async () => {
    const { emitir, escrito, sessionManager } = abrir("tui", { entradas: [MENSAJE] });
    emitir("session_start");
    await emitir("session_shutdown", { reason: "quit" });
    for (const dato of [/Thanks for using/, /hola null/, /1 message/, /modelo-a/, /\/proyectos\/qode · rama-de-prueba/]) {
        assert.match(escrito(), dato);
    }
    assert.equal(sessionManager.isPersisted(), false);
});

test("sin mensajes solo se despide", async () => {
    const { emitir, escrito } = abrir("tui");
    emitir("session_start");
    await emitir("session_shutdown", { reason: "quit" });
    assert.match(escrito(), /Thanks for using/);
    assert.doesNotMatch(escrito(), /FOLDER/);
});

test("no escribe al cambiar de sesión, sin TUI ni con la TUI en marcha", async () => {
    for (const [mode, reason, parada] of [
        ["tui", "new", true],
        ["tui", "reload", true],
        ["print", "quit", true],
        ["tui", "quit", false],
    ] as const) {
        const { emitir, escrito, sessionManager } = abrir(mode, { parada, entradas: [MENSAJE] });
        emitir("session_start");
        await emitir("session_shutdown", { reason });
        assert.equal(escrito(), "", `${mode} ${reason}`);
        assert.equal(sessionManager.isPersisted(), true);
    }
});
