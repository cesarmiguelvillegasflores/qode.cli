import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { herramientaPregunta, preguntar } from "../../src/extensiones/preguntas/herramienta.ts";
import { preguntas } from "../../src/extensiones/preguntas/index.ts";

const OPCIONES = [{ label: "npm", description: "el de siempre" }, { label: "pnpm" }];

function interfaz(elegir: (opciones: string[]) => string | undefined, escrito?: string) {
    const vistas: string[][] = [];
    return {
        vistas,
        ui: {
            select: async (_titulo: string, opciones: string[]) => {
                vistas.push(opciones);
                return elegir(opciones);
            },
            input: async () => escrito,
        },
    };
}

test("devuelve la opción elegida, sin su descripción", async () => {
    const { ui, vistas } = interfaz((opciones) => opciones[0]);
    assert.equal(await preguntar(ui, "¿Cuál?", OPCIONES), "npm");
    assert.deepEqual(vistas[0], ["1. npm · el de siempre", "2. pnpm", "Other answer…"]);
});

test("deja escribir otra respuesta, y vacía o Esc no es respuesta", async () => {
    const otra = (opciones: string[]) => opciones.at(-1);
    assert.equal(await preguntar(interfaz(otra, " bun ").ui, "¿Cuál?", OPCIONES), "bun");
    assert.equal(await preguntar(interfaz(otra, "  ").ui, "¿Cuál?", OPCIONES), undefined);
    assert.equal(await preguntar(interfaz(() => undefined).ui, "¿Cuál?", OPCIONES), undefined);
});

test("sin respuesta, el agente se detiene", async () => {
    const { ui } = interfaz(() => undefined);
    const resultado = await herramientaPregunta.execute(
        "1",
        { question: "¿Cuál?", options: OPCIONES },
        undefined,
        undefined,
        { ui } as never,
    );
    assert.equal(resultado.terminate, true);
});

test("sin interfaz no está entre las herramientas", () => {
    for (const hasUI of [true, false]) {
        let activas = ["read", "ask_user"];
        let alEmpezar: Function = () => {};
        preguntas({
            registerTool() {},
            on: (_e: string, f: Function) => (alEmpezar = f),
            getActiveTools: () => activas,
            setActiveTools: (nuevas: string[]) => (activas = nuevas),
        } as unknown as ExtensionAPI);
        alEmpezar({}, { hasUI });
        assert.equal(activas.includes("ask_user"), hasUI);
    }
});
