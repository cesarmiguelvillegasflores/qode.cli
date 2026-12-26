import assert from "node:assert/strict";
import { test } from "node:test";
import { Container } from "@earendil-works/pi-tui";
import { noQuestions } from "../../src/shared/tui.ts";

test("un overlay se esconde solo mientras una pregunta ocupa el sitio del chat", () => {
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
    // Pi aún no le dio el foco: tiene que saber que era del panel para devolvérselo.
    assert.equal(visible(), true);
    focusTarget = question;
    assert.equal(visible(), false);

    // Pi repone el editor antes de cambiar el foco.
    container.clear();
    container.addChild(chat);
    assert.equal(visible(), true);
});
