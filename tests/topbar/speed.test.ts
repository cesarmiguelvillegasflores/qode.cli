import assert from "node:assert/strict";
import { test } from "node:test";
import { createSpeedometer } from "../../src/extensions/topbar/speed.ts";

function prepare() {
    let now = 0;
    const v = createSpeedometer(() => now);
    return {
        v,
        answer(ms: number, output: number, stopReason = "stop") {
            v.start();
            now += 5000; // Lo que tarda en empezar no cuenta.
            v.write();
            now += ms;
            v.write();
            v.terminate({ stopReason, usage: { output } });
        },
    };
}

test("mide desde que el modelo empieza a escribir", () => {
    const { v, answer } = prepare();
    assert.equal(v.speed, null);
    answer(2000, 100);
    assert.equal(v.speed, 50);
});

test("una respuesta cortada, con error, vacía o de golpe deja la anterior", () => {
    const { v, answer } = prepare();
    answer(2000, 100);
    answer(2000, 10, "aborted");
    answer(2000, 10, "error");
    answer(2000, 0);
    answer(100, 500);
    assert.equal(v.speed, 50);
    v.forget();
    assert.equal(v.speed, null);
});
