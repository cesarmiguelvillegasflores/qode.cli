import assert from "node:assert/strict";
import { test } from "node:test";
import { createQuestion } from "../../src/extensions/help/question.ts";
import { findTopic } from "../../src/extensions/help/topics.ts";

test("la pregunta libre va tal cual", () => {
    const question = "¿Cómo deshago\nlo último?";
    const text = createQuestion(question, "es");
    assert.ok(text.startsWith(`The user opened qode.cli's help and asks: ${question}\n`));
    assert.match(text, /Spanish/);
    // Con todos los datos, para no inventar.
    assert.ok(text.includes(findTopic("sessions")!.data));
});
