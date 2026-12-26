import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { questionTool, askQuestion } from "../../src/extensions/questions/tool.ts";
import { questions } from "../../src/extensions/questions/index.ts";

const OPTIONS = [{ label: "npm", description: "el de siempre" }, { label: "pnpm" }];

function fakeUi(choose: (options: string[]) => string | undefined, written?: string) {
    const views: string[][] = [];
    return {
        views,
        ui: {
            select: async (_title: string, options: string[]) => {
                views.push(options);
                return choose(options);
            },
            input: async () => written,
        },
    };
}

test("devuelve la opción elegida, sin su descripción", async () => {
    const { ui, views } = fakeUi((options) => options[0]);
    assert.equal(await askQuestion(ui, "¿Cuál?", OPTIONS), "npm");
    assert.deepEqual(views[0], ["1. npm · el de siempre", "2. pnpm", "Other answer…"]);
});

test("deja escribir otra respuesta, y vacía o Esc no es respuesta", async () => {
    const another = (options: string[]) => options.at(-1);
    assert.equal(await askQuestion(fakeUi(another, " bun ").ui, "¿Cuál?", OPTIONS), "bun");
    assert.equal(await askQuestion(fakeUi(another, "  ").ui, "¿Cuál?", OPTIONS), undefined);
    assert.equal(await askQuestion(fakeUi(() => undefined).ui, "¿Cuál?", OPTIONS), undefined);
});

test("sin respuesta, el agente se detiene", async () => {
    const { ui } = fakeUi(() => undefined);
    const result = await questionTool.execute(
        "1",
        { question: "¿Cuál?", options: OPTIONS },
        undefined,
        undefined,
        { ui } as never,
    );
    assert.equal(result.terminate, true);
});

test("sin interfaz no está entre las herramientas", () => {
    for (const hasUI of [true, false]) {
        let activeOnes = ["read", "ask_user"];
        let onStart: Function = () => {};
        questions({
            registerTool() {},
            on: (_e: string, f: Function) => (onStart = f),
            getActiveTools: () => activeOnes,
            setActiveTools: (newOnes: string[]) => (activeOnes = newOnes),
        } as unknown as ExtensionAPI);
        onStart({}, { hasUI });
        assert.equal(activeOnes.includes("ask_user"), hasUI);
    }
});
