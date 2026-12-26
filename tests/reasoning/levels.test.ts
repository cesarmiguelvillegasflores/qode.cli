import assert from "node:assert/strict";
import { test } from "node:test";
import { moveLevel } from "../../src/extensions/reasoning/levels.ts";

const ALL = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

// Ajusta el nivel pedido como Pi: al admitido más cercano hacia arriba y, si no
// hay, hacia abajo.
function modelWith(accepted: string[], level: string) {
    const status = { level };
    const pi = {
        getThinkingLevel: () => status.level,
        setThinkingLevel(requested: string) {
            const i = ALL.indexOf(requested);
            const order = [...ALL.slice(i), ...ALL.slice(0, i).reverse()];
            status.level = order.find((n) => accepted.includes(n))!;
        },
    } as unknown as Parameters<typeof moveLevel>[0];
    return { status, pi };
}

test("sube y baja por los niveles que admite el modelo, sin dar la vuelta", () => {
    for (const accepted of [ALL, ["off", "low", "high"], ["minimal", "medium", "max"], ["high"]]) {
        const { status, pi } = modelWith(accepted, accepted[0]!);
        for (const next of accepted.slice(1)) {
            assert.equal(moveLevel(pi, 1), true);
            assert.equal(status.level, next);
        }
        assert.equal(moveLevel(pi, 1), false);
        assert.equal(status.level, accepted.at(-1));
        for (const previous of accepted.slice(0, -1).reverse()) {
            assert.equal(moveLevel(pi, -1), true);
            assert.equal(status.level, previous);
        }
        assert.equal(moveLevel(pi, -1), false);
        assert.equal(status.level, accepted[0]);
    }
});
