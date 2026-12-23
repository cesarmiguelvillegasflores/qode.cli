import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { inicio } from "../../src/extensiones/inicio/index.ts";

function abrir(mode: string, git: () => Promise<{ code: number; stdout: string }>) {
    const manejadores = new Map<string, Function>();
    let cabecera: { render(ancho: number): string[] } | undefined;
    let redibujados = 0;
    let nivel = "medium";

    inicio("1.2.3")({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        exec: git,
        getThinkingLevel: () => nivel,
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        cwd: join(homedir(), "proyecto"),
        model: { id: "modelo-a", provider: "a", api: "a", reasoning: true },
        modelRegistry: {
            getProviderDisplayName: (id: string) => `Proveedor ${id.toUpperCase()}`,
        },
        ui: {
            setHeader: (crear: Function) => {
                cabecera = crear(
                    { requestRender: () => redibujados++ },
                    { fg: (_color: string, texto: string) => texto },
                );
            },
        },
    };

    return {
        ctx,
        emitir: (evento: string) => manejadores.get(evento)?.({}, ctx),
        cambiarNivel: (nuevo: string) => (nivel = nuevo),
        texto: () => cabecera?.render(100).join("\n"),
        redibujados: () => redibujados,
    };
}

const enMain = async () => ({ code: 0, stdout: "main\n" });

test("muestra los datos de la sesión y la rama cuando git responde", async () => {
    const { emitir, texto, redibujados } = abrir("tui", enMain);
    emitir("session_start");
    assert.match(texto() ?? "", /qode v1\.2\.3/);
    assert.match(texto() ?? "", /Proveedor A/);
    assert.match(texto() ?? "", /modelo-a · medium/);
    assert.match(texto() ?? "", /~[\\/]proyecto/);
    assert.doesNotMatch(texto() ?? "", /Branch/);

    await setImmediate();
    assert.match(texto() ?? "", /Branch {4}main/);
    assert.equal(redibujados(), 1);
});

test("refleja el cambio de proveedor, modelo y nivel", () => {
    const { ctx, emitir, cambiarNivel, texto } = abrir("tui", enMain);
    emitir("session_start");

    ctx.model = { id: "modelo-b", provider: "b", api: "b", reasoning: true };
    emitir("model_select");
    assert.match(texto() ?? "", /Proveedor B/);
    assert.match(texto() ?? "", /modelo-b · medium/);

    cambiarNivel("high");
    emitir("thinking_level_select");
    assert.match(texto() ?? "", /modelo-b · high/);

    ctx.model = { id: "modelo-c", provider: "b", api: "b", reasoning: false };
    emitir("model_select");
    assert.doesNotMatch(texto() ?? "", /modelo-c ·/);
});

test("sin sesión iniciada invita a usar /login", () => {
    const { ctx, emitir, texto } = abrir("tui", enMain);
    // El modelo de relleno de Pi.
    ctx.model = { id: "unknown", provider: "unknown", api: "unknown", reasoning: false };
    emitir("session_start");
    assert.match(texto() ?? "", /none · use \/login/);
    assert.doesNotMatch(texto() ?? "", /Provider|unknown/);
});

test("sin git no muestra la rama", async () => {
    for (const git of [
        async () => ({ code: 128, stdout: "" }),
        async () => {
            throw new Error("git no existe");
        },
    ]) {
        const { emitir, texto } = abrir("tui", git);
        emitir("session_start");
        await setImmediate();
        assert.doesNotMatch(texto() ?? "", /Branch/);
    }
});

test("no hace nada fuera de la interfaz", () => {
    for (const modo of ["rpc", "json", "print"]) {
        const { emitir, texto } = abrir(modo, enMain);
        emitir("session_start");
        assert.equal(texto(), undefined);
    }
});
