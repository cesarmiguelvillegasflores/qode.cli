import assert from "node:assert/strict";
import { test } from "node:test";
import { moverNivel } from "../../src/extensiones/razonamiento/niveles.ts";

const TODOS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

// Ajusta el nivel pedido como Pi: al admitido más cercano hacia arriba y, si no
// hay, hacia abajo.
function modeloCon(admitidos: string[], nivel: string) {
    const estado = { nivel };
    const pi = {
        getThinkingLevel: () => estado.nivel,
        setThinkingLevel(pedido: string) {
            const i = TODOS.indexOf(pedido);
            const orden = [...TODOS.slice(i), ...TODOS.slice(0, i).reverse()];
            estado.nivel = orden.find((n) => admitidos.includes(n))!;
        },
    } as unknown as Parameters<typeof moverNivel>[0];
    return { estado, pi };
}

test("sube y baja por los niveles que admite el modelo, sin dar la vuelta", () => {
    for (const admitidos of [TODOS, ["off", "low", "high"], ["minimal", "medium", "max"], ["high"]]) {
        const { estado, pi } = modeloCon(admitidos, admitidos[0]!);
        for (const siguiente of admitidos.slice(1)) {
            assert.equal(moverNivel(pi, 1), true);
            assert.equal(estado.nivel, siguiente);
        }
        assert.equal(moverNivel(pi, 1), false);
        assert.equal(estado.nivel, admitidos.at(-1));
        for (const anterior of admitidos.slice(0, -1).reverse()) {
            assert.equal(moverNivel(pi, -1), true);
            assert.equal(estado.nivel, anterior);
        }
        assert.equal(moverNivel(pi, -1), false);
        assert.equal(estado.nivel, admitidos[0]);
    }
});
