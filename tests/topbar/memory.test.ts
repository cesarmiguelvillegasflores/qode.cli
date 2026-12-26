import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createMemory, readMemories } from "../../src/extensions/topbar/memory.ts";

const FIVE_HOURS = { windows: [{ name: "5h", percentage: 30, resetAt: 1_000 }] };

async function withFolder(testCase: (file: string) => Promise<void>) {
    const folder = await mkdtemp(join(tmpdir(), "qode-usage-"));
    try {
        await testCase(join(folder, "agent", "qode-usage.json"));
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

test("without a file, the memory lives only in the process", async () => {
    const memory = createMemory();
    assert.equal(memory.remember("anthropic"), undefined);
    await memory.save("anthropic", FIVE_HOURS, 5);
    await memory.update();
    assert.deepEqual(memory.remember("anthropic"), { usage: FIVE_HOURS, when: 5 });
});

test("another qode window sees what was saved, creating the folder", async () => {
    await withFolder(async (file) => {
        const oneOf = createMemory(() => file);
        const another = createMemory(() => file);
        await oneOf.save("anthropic", FIVE_HOURS, 5);

        await another.update();
        assert.deepEqual(another.remember("anthropic"), { usage: FIVE_HOURS, when: 5 });
    });
});

test("on saving keeps other windows' plans and the newest of each", async () => {
    await withFolder(async (file) => {
        const oneOf = createMemory(() => file);
        const another = createMemory(() => file);
        await oneOf.save("openrouter", { spent: 2 }, 10);
        await another.save("anthropic", FIVE_HOURS, 20);
        // An old datum does not overwrite the other window's new one.
        await oneOf.save("anthropic", { spent: 9 }, 15);

        const saved = readMemories(await readFile(file, "utf8"));
        assert.deepEqual(Object.fromEntries(saved), {
            openrouter: { usage: { spent: 2 }, when: 10 },
            anthropic: { usage: FIVE_HOURS, when: 20 },
        });
    });
});

test("a damaged file or one with odd data breaks nothing", async () => {
    await withFolder(async (file) => {
        const memory = createMemory(() => file);
        await memory.update();
        assert.equal(memory.remember("anthropic"), undefined);

        await memory.save("anthropic", FIVE_HOURS, 5);
        await writeFile(file, "{no es json");
        await memory.update();
        assert.deepEqual(memory.remember("anthropic"), { usage: FIVE_HOURS, when: 5 });
    });

    assert.deepEqual(readMemories("[]").size, 0);
    assert.deepEqual(
        Object.fromEntries(
            readMemories(
                JSON.stringify({
                    ok: { usage: { windows: [{ percentage: 1 }] }, when: 1 },
                    noWhen: { usage: { spent: 1 } },
                    badWindow: { usage: { windows: [{ percentage: "1" }] }, when: 1 },
                    nothing: null,
                }),
            ),
        ),
        { ok: { usage: { windows: [{ percentage: 1 }] }, when: 1 } },
    );
});
