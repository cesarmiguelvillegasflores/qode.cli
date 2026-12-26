import type { TestContext } from "node:test";

/**
 * Un reloj que solo avanza con `tick()`. El de Node 22 sigue llamando a un intervalo que
 * se cancela desde su propia función; uno de verdad no lo hace.
 */
export function relojFalso(t: TestContext, now = 1_000_000) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now });
    const { setInterval: poner, clearInterval: quitar } = globalThis;
    const cancelados = new WeakSet<object>();
    t.mock.method(globalThis, "setInterval", (funcion: () => void, ms: number) => {
        const reloj: NodeJS.Timeout = poner(() => {
            if (!cancelados.has(reloj)) {
                funcion();
            }
        }, ms);
        return reloj;
    });
    t.mock.method(globalThis, "clearInterval", (reloj: NodeJS.Timeout | undefined) => {
        if (reloj) {
            cancelados.add(reloj);
        }
        quitar(reloj);
    });
    return t.mock.timers;
}
