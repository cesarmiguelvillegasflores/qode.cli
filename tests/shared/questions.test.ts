import assert from "node:assert/strict";
import { test } from "node:test";
import { Container } from "@earendil-works/pi-tui";
import { sinPreguntas } from "../../src/shared/tui.ts";

test("un overlay se esconde solo mientras una pregunta ocupa el sitio del chat", () => {
    const chat = { actionHandlers: {}, onSubmit() {}, render: () => [], invalidate() {} };
    const pregunta = { render: () => [], invalidate() {} };
    const panel = { render: () => [], invalidate() {} };
    const contenedor = new Container();
    contenedor.addChild(chat);
    let foco: object = panel;
    const visible = sinPreguntas({ children: [contenedor], getFocusedComponent: () => foco } as any);
    assert.equal(visible(), true);

    contenedor.clear();
    contenedor.addChild(pregunta);
    // Pi aún no le dio el foco: tiene que saber que era del panel para devolvérselo.
    assert.equal(visible(), true);
    foco = pregunta;
    assert.equal(visible(), false);

    // Pi repone el editor antes de cambiar el foco.
    contenedor.clear();
    contenedor.addChild(chat);
    assert.equal(visible(), true);
});
