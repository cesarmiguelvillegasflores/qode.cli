import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { braille, octante } from "../../src/comun/puntos.ts";

// Los bits de unos puntos, contados de 1 a 8 como en los nombres de Unicode.
const bits = (puntos: string) => [...puntos].reduce((suma, punto) => suma | (1 << (Number(punto) - 1)), 0);

test("cada octante es el de sus puntos en Unicode", () => {
    // El primero, el último y varios alrededor de los que ya existían.
    const NOMBRES: Record<string, number> = {
        "3": 0x1cd00, "23": 0x1cd01, "4": 0x1cd03, "14": 0x1cd04, "1346": 0x1cd24, "56": 0x1cd27,
        "2456": 0x1cd31, "367": 0x1cd55, "234567": 0x1cd6f, "1345678": 0x1cde4, "2345678": 0x1cde5,
        "1": 0x1cea8, "2": 0x1ceab, "7": 0x1cea3, "8": 0x1cea0, "12": 0x1fb82, "123456": 0x1fb85,
        "35": 0x1fbe6, "46": 0x1fbe7,
    };
    for (const [puntos, codigo] of Object.entries(NOMBRES)) {
        assert.equal(octante(bits(puntos)).codePointAt(0), codigo, puntos);
    }
    assert.equal(octante(bits("135678")), "▙");
    assert.equal(octante(bits("12345678")), "█");
    assert.equal(octante(0), " ");
});

test("los 256 dibujos son distintos y ocupan una columna, también en braille", () => {
    for (const trazo of [octante, braille]) {
        const todos = Array.from({ length: 256 }, (_, i) => trazo(i));
        assert.equal(new Set(todos).size, 256);
        assert.ok(todos.every((c) => visibleWidth(c) === 1));
    }
    assert.equal(braille(bits("1")), "⠁");
    assert.equal(braille(bits("2")), "⠈");
    assert.equal(braille(bits("78")), "⣀");
});
