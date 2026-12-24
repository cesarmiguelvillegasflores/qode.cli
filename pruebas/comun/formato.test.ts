import assert from "node:assert/strict";
import { test } from "node:test";
import { formatearCosto, formatearTiempo, formatearTokens } from "../../src/comun/formato.ts";

test("el costo lleva más decimales cuando es pequeño", () => {
    assert.deepEqual([0, 1.23456, 12.5].map(formatearCosto), ["$0.000", "$1.235", "$12.50"]);
});

test("el tiempo se acorta y redondea hacia arriba al minuto", () => {
    assert.deepEqual(
        [30_000, 45 * 60_000, 2 * 3_600_000 + 5 * 60_000, 3 * 86_400_000 + 4 * 3_600_000].map(formatearTiempo),
        ["1m", "45m", "2h05m", "3d4h"],
    );
});

test("los tokens se escriben en miles o millones", () => {
    assert.deepEqual(
        [0, 999, 1000, 9_340, 9_990, 182_400, 999_600, 1_240_000].map(formatearTokens),
        ["0", "999", "1k", "9.3k", "10k", "182k", "1M", "1.2M"],
    );
});
