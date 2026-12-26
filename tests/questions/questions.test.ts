import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { questionTool, askQuestion } from "../../src/extensions/questions/tool.ts";
import { questions } from "../../src/extensions/questions/index.ts";

const OPTIONS = [{ label: "npm", description: "the usual" }, { label: "pnpm" }];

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

test("returns the chosen option, without its description", async () => {
    const { ui, views } = fakeUi((options) => options[0]);
    assert.equal(await askQuestion(ui, "Which one?", OPTIONS), "npm");
    assert.deepEqual(views[0], ["1. npm · the usual", "2. pnpm", "Other answer…"]);
});

test("lets another answer be written, and empty or Esc is not an answer", async () => {
    const another = (options: string[]) => options.at(-1);
    assert.equal(await askQuestion(fakeUi(another, " bun ").ui, "Which one?", OPTIONS), "bun");
    assert.equal(await askQuestion(fakeUi(another, "  ").ui, "Which one?", OPTIONS), undefined);
    assert.equal(await askQuestion(fakeUi(() => undefined).ui, "Which one?", OPTIONS), undefined);
});

test("without an answer, the agent stops", async () => {
    const { ui } = fakeUi(() => undefined);
    const result = await questionTool.execute(
        "1",
        { question: "Which one?", options: OPTIONS },
        undefined,
        undefined,
        { ui } as never,
    );
    assert.equal(result.terminate, true);
});

test("without an interface it is not among the tools", () => {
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
