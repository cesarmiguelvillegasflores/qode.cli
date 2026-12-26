import assert from "node:assert/strict";
import { test } from "node:test";
import { createQuestion } from "../../src/extensions/help/question.ts";
import { findTopic } from "../../src/extensions/help/topics.ts";

test("the free question goes as is", () => {
    const question = "How do I undo\nthe last one?";
    const text = createQuestion(question, "es");
    assert.ok(text.startsWith(`The user opened qode.cli's help and asks: ${question}\n`));
    assert.match(text, /Spanish/);
    // With all the data, so as not to make things up.
    assert.ok(text.includes(findTopic("sessions")!.data));
});
