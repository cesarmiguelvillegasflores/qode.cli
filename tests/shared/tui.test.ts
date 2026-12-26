import assert from "node:assert/strict";
import { test } from "node:test";
import type { TUI } from "@earendil-works/pi-tui";
import { scrolledRowCount } from "../../src/shared/tui.ts";

test("lee lo desplazado en las dos TUI de Pi, y 0 si no lo dice", () => {
    const withValue = (tui: object) => scrolledRowCount(tui as TUI);
    assert.equal(withValue({ viewportTop: 12 }), 12);
    assert.equal(withValue({ captureRenderState: () => ({ previousViewportTop: 5 }) }), 5);
    assert.equal(withValue({}), 0);
});
