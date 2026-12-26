import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { braille, octant } from "../../src/shared/dots.ts";

// The bits of some dots, counted from 1 to 8 as in Unicode's names.
const bits = (dots: string) => [...dots].reduce((sumValue, dot) => sumValue | (1 << (Number(dot) - 1)), 0);

test("each octant is that of its dots in Unicode", () => {
    // The first, the last and several around those that already existed.
    const NAMES: Record<string, number> = {
        "3": 0x1cd00, "23": 0x1cd01, "4": 0x1cd03, "14": 0x1cd04, "1346": 0x1cd24, "56": 0x1cd27,
        "2456": 0x1cd31, "367": 0x1cd55, "234567": 0x1cd6f, "1345678": 0x1cde4, "2345678": 0x1cde5,
        "1": 0x1cea8, "2": 0x1ceab, "7": 0x1cea3, "8": 0x1cea0, "12": 0x1fb82, "123456": 0x1fb85,
        "35": 0x1fbe6, "46": 0x1fbe7,
    };
    for (const [dots, code] of Object.entries(NAMES)) {
        assert.equal(octant(bits(dots)).codePointAt(0), code, dots);
    }
    assert.equal(octant(bits("135678")), "▙");
    assert.equal(octant(bits("12345678")), "█");
    assert.equal(octant(0), " ");
});

test("the 256 drawings are different and take one column, in braille too", () => {
    for (const stroke of [octant, braille]) {
        const allItems = Array.from({ length: 256 }, (_, i) => stroke(i));
        assert.equal(new Set(allItems).size, 256);
        assert.ok(allItems.every((c) => visibleWidth(c) === 1));
    }
    assert.equal(braille(bits("1")), "⠁");
    assert.equal(braille(bits("2")), "⠈");
    assert.equal(braille(bits("78")), "⣀");
});
