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

test("sin archivo, la memoria vive solo en el proceso", async () => {
    const memory = createMemory();
    assert.equal(memory.remember("anthropic"), undefined);
    await memory.save("anthropic", FIVE_HOURS, 5);
    await memory.update();
    assert.deepEqual(memory.remember("anthropic"), { usage: FIVE_HOURS, when: 5 });
});

test("otra ventana de qode ve lo que se guardó, creando la carpeta", async () => {
    await withFolder(async (file) => {
        const oneOf = createMemory(() => file);
        const another = createMemory(() => file);
        await oneOf.save("anthropic", FIVE_HOURS, 5);

        await another.update();
        assert.deepEqual(another.remember("anthropic"), { usage: FIVE_HOURS, when: 5 });
    });
});

test("al guardar conserva los planes de otras ventanas y lo más nuevo de cada uno", async () => {
    await withFolder(async (file) => {
        const oneOf = createMemory(() => file);
        const another = createMemory(() => file);
        await oneOf.save("openrouter", { spent: 2 }, 10);
        await another.save("anthropic", FIVE_HOURS, 20);
        // Un dato viejo no pisa al nuevo de la otra ventana.
        await oneOf.save("anthropic", { spent: 9 }, 15);

        const saved = readMemories(await readFile(file, "utf8"));
        assert.deepEqual(Object.fromEntries(saved), {
            openrouter: { usage: { spent: 2 }, when: 10 },
            anthropic: { usage: FIVE_HOURS, when: 20 },
        });
    });
});

test("un archivo dañado o con datos raros no rompe nada", async () => {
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
