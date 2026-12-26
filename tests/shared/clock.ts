import type { TestContext } from "node:test";

/**
 * Un reloj que solo avanza con `tick()`. El de Node 22 sigue llamando a un intervalo que
 * se cancela desde su propia función; uno de verdad no lo hace.
 */
export function fakeClock(t: TestContext, now = 1_000_000) {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now });
    const { setInterval: put, clearInterval: remove } = globalThis;
    const cancelledItems = new WeakSet<object>();
    t.mock.method(globalThis, "setInterval", (fn: () => void, ms: number) => {
        const clock: NodeJS.Timeout = put(() => {
            if (!cancelledItems.has(clock)) {
                fn();
            }
        }, ms);
        return clock;
    });
    t.mock.method(globalThis, "clearInterval", (clock: NodeJS.Timeout | undefined) => {
        if (clock) {
            cancelledItems.add(clock);
        }
        remove(clock);
    });
    return t.mock.timers;
}
