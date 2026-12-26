import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { placeholders, transmission } from "../../src/shared/kitty.ts";
import { raster } from "../../src/shared/null/icon.ts";
import { SPRITE } from "../../src/shared/pet.ts";

test("the icon is the sprite pixel by pixel, centered and never stretched", () => {
    for (const [width, height] of [[9, 18], [11, 26], [22, 52]] as const) {
        const image = raster(width, height);
        const pixels = image.paint(
            SPRITE.map((row) => [...row].map((dot) => (dot === "#" ? ([1, 2, 3] as const) : undefined))),
            image.scale,
        );
        assert.equal(pixels.length, image.width * image.height * 4);
        const left = Math.floor((image.width - 28 * image.scale) / 2);
        const top = Math.floor((image.height - 25 * image.scale) / 2);
        assert.ok(left >= 0 && top >= 0, `${width}×${height}`);
        SPRITE.forEach((row, y) =>
            [...row].forEach((dot, x) => {
                for (let dy = 0; dy < image.scale; dy++) {
                    for (let dx = 0; dx < image.scale; dx++) {
                        const at = ((top + y * image.scale + dy) * image.width + left + x * image.scale + dx) * 4;
                        assert.equal(pixels[at + 3], dot === "#" ? 255 : 0);
                    }
                }
            }),
        );
        // Twice the canvas of a pose fits too.
        assert.ok(52 * image.scale <= image.width && 32 * image.scale <= image.height);
    }
});

test("its place is taken by one character per cell, and it is sent in chunks", () => {
    const lines = placeholders(0x51a001, 5, 2);
    assert.equal(lines.length, 2);
    assert.ok(lines.every((line) => visibleWidth(line) === 5 && line.startsWith("\x1b[38;2;81;160;1m")));

    const sequence = transmission(7, { rgba: Buffer.alloc(52 * 52 * 4), width: 52, height: 52 }, 5, 2);
    const chunks = sequence.split("\x1b\\").filter(Boolean);
    assert.ok(chunks.length > 1 && chunks.every((chunk) => chunk.split(";")[1]!.length <= 4096));
    assert.match(chunks[0]!, /^\x1b_Ga=T,U=1,f=32,s=52,v=52,c=5,r=2,i=7,q=2,m=1;/);
    assert.match(chunks.at(-1)!, /^\x1b_Gq=2,m=0;/);
    // A PNG carries its own size.
    assert.match(transmission(7, { png: Buffer.from("png") }, 5, 2), /^\x1b_Ga=T,U=1,f=100,c=5,r=2,i=7,q=2,m=0;cG5n\x1b\\$/);
});
