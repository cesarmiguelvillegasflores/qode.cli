import assert from "node:assert/strict";
import { test } from "node:test";
import { nameOf, recommend } from "../../src/extensions/profiles/recommend.ts";
import { candidates } from "../../src/shared/profiles.ts";

const model = (id: string, output: number, more: object = {}) =>
    ({ provider: "a", id, reasoning: true, contextWindow: 200_000, cost: { input: output / 5, output }, ...more }) as never;

const account = [
    model("claude-haiku-4-5-20251001", 5),
    model("claude-haiku-4-5", 5),
    model("claude-haiku-5-5", 0.5),
    model("claude-sonnet-4-6", 15),
    model("claude-sonnet-5-6", 10),
    model("claude-sonnet-5", 10),
    model("claude-opus-4-8", 25),
    model("claude-opus-5-6", 20),
    model("claude-fable-5", 50),
    model("claude-fable-5-2", 40),
];

const current = { provider: "a", id: "claude-sonnet-5-5" };
const ids = (models: { id: string }[]) => models.map((m) => m.id);

test("takes the latest of each family, from the cheapest", () => {
    assert.deepEqual(ids(candidates(account, current)), [
        "claude-haiku-5-5",
        "claude-sonnet-5-6",
        "claude-opus-5-6",
        "claude-fable-5-2",
    ]);
});

test("only the provider in use, and models an agent can work with", () => {
    const others = [
        model("big", 30, { provider: "b" }),
        model("no-reasoning", 30, { reasoning: false }),
        model("small-context", 30, { contextWindow: 8000 }),
        model("free", 0),
        model("priceless", 600),
        model("claude-opus-9:free", 1),
        model("~claude-latest", 1),
    ];
    assert.deepEqual(candidates(others, current), []);
    const routed = [
        model("anthropic/claude-opus-5.6", 20),
        model("openai/gpt-6", 20),
        model("~anthropic/claude-opus-latest", 20),
    ];
    assert.deepEqual(ids(candidates(routed, { provider: "a", id: "anthropic/claude-sonnet-5.6" })), [
        "anthropic/claude-opus-5.6",
    ]);
});

test("each recommended profile gives every role a model and a level", () => {
    const sorted = candidates(account, current);
    const pick = (kind: "quality" | "balanced" | "saving") =>
        Object.fromEntries(
            Object.entries(recommend(kind, sorted)!).map(([role, c]) => [
                role,
                `${c.model!.slice("a/claude-".length)} ${c.thinking}`,
            ]),
        );
    assert.deepEqual(pick("quality"), {
        main: "fable-5-2 high",
        explorer: "sonnet-5-6 medium",
        writer: "opus-5-6 high",
        verifier: "opus-5-6 high",
        review: "opus-5-6 high",
        guard: "sonnet-5-6 off",
    });
    assert.deepEqual(pick("balanced"), {
        main: "opus-5-6 medium",
        explorer: "haiku-5-5 low",
        writer: "sonnet-5-6 medium",
        verifier: "sonnet-5-6 medium",
        review: "sonnet-5-6 medium",
        guard: "haiku-5-5 off",
    });
    assert.deepEqual(pick("saving"), {
        main: "sonnet-5-6 low",
        explorer: "haiku-5-5 low",
        writer: "sonnet-5-6 low",
        verifier: "haiku-5-5 low",
        review: "haiku-5-5 low",
        guard: "haiku-5-5 off",
    });
});

test("with a single model there is nothing to recommend", () => {
    assert.equal(recommend("quality", candidates([model("only-one", 5)], current)), undefined);
    const two = recommend("quality", [model("cheap", 1), model("dear", 9)])!;
    assert.deepEqual([two.main!.model, two.writer!.model, two.explorer!.model], ["a/dear", "a/dear", "a/dear"]);
});

test("a profile is named after the recommended one it still is", () => {
    const sorted = candidates(account, current);
    for (const kind of ["quality", "balanced", "saving"] as const) {
        assert.equal(nameOf(recommend(kind, sorted)!, account), kind);
    }
    const balanced = recommend("balanced", sorted)!;
    assert.equal(nameOf({ ...balanced, writer: { ...balanced.writer, thinking: "max" } }, account), "custom");
    assert.equal(nameOf({ explorer: { thinking: "low" } }, account), "custom");
    assert.equal(nameOf({}, account), "none");
});
