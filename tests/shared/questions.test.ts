import assert from "node:assert/strict";
import { test } from "node:test";
import { Container } from "@earendil-works/pi-tui";
import { noQuestions } from "../../src/shared/tui.ts";

test("an overlay hides only while a question takes the chat's place", () => {
    const chat = { actionHandlers: {}, onSubmit() {}, render: () => [], invalidate() {} };
    const question = { render: () => [], invalidate() {} };
    const panel = { render: () => [], invalidate() {} };
    const container = new Container();
    container.addChild(chat);
    let focusTarget: object = panel;
    const visible = noQuestions({ children: [container], getFocusedComponent: () => focusTarget } as any);
    assert.equal(visible(), true);

    container.clear();
    container.addChild(question);
    // Pi did not give it the focus yet: it has to know it was the panel's to give it back.
    assert.equal(visible(), true);
    focusTarget = question;
    assert.equal(visible(), false);

    // Pi restores the editor before changing the focus.
    container.clear();
    container.addChild(chat);
    assert.equal(visible(), true);
});
