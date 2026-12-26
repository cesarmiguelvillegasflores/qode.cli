import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { arrange, cellsFor, loadPicture } from "../../src/extensions/images/preview.ts";

const CELL = { widthPx: 10, heightPx: 20 };

test("a thumbnail keeps the proportions of its image", () => {
    assert.deepEqual(cellsFor({ width: 1000, height: 1000 }, CELL, 6), { columns: 12, rows: 6 });
    // Too wide for its rows: it loses height instead.
    assert.deepEqual(cellsFor({ width: 1920, height: 1080 }, CELL, 10), { columns: 32, rows: 9 });
    assert.deepEqual(cellsFor({ width: 1920, height: 1080 }, CELL, 6, 16), { columns: 16, rows: 5 });
    // A small one is not enlarged.
    assert.deepEqual(cellsFor({ width: 20, height: 20 }, CELL, 6), { columns: 2, rows: 1 });
});

test("they go side by side, each with its label below, and wrap when they do not fit", () => {
    const thumbnails = [
        { lines: ["AAAA", "AAAA"], columns: 4, label: "one" },
        { lines: ["BB"], columns: 2, label: "number two" },
    ];
    const paint = (label: string) => label;
    assert.deepEqual(arrange(thumbnails, 40, paint), ["AAAA   BB", "AAAA   number two", "one"]);
    assert.deepEqual(arrange(thumbnails, 12, paint), ["AAAA", "AAAA", "one", "BB", "number two"]);
    assert.deepEqual(arrange([], 40, paint), []);
});

test("loads a PNG with its size, and nothing from what is not an image", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-preview-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const image = join(folder, "a.png");
    // One red dot.
    const dot =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==";
    writeFileSync(image, Buffer.from(dot, "base64"));
    const picture = await loadPicture(image);
    assert.deepEqual([picture?.width, picture?.height, picture?.png.toString("ascii", 1, 4)], [1, 1, "PNG"]);
    writeFileSync(join(folder, "b.png"), "not an image");
    assert.equal(await loadPicture(join(folder, "b.png")), undefined);
    assert.equal(await loadPicture(join(folder, "none")), undefined);
});
