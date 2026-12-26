import assert from "node:assert/strict";
import { test } from "node:test";
import type { TUI } from "@earendil-works/pi-tui";
import { filasDesplazadas } from "../../src/shared/tui.ts";

test("lee lo desplazado en las dos TUI de Pi, y 0 si no lo dice", () => {
    const con = (tui: object) => filasDesplazadas(tui as TUI);
    assert.equal(con({ viewportTop: 12 }), 12);
    assert.equal(con({ captureRenderState: () => ({ previousViewportTop: 5 }) }), 5);
    assert.equal(con({}), 0);
});
