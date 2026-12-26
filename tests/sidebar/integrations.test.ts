import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { statusOf, readServers } from "../../src/extensions/sidebar/mcp.ts";
import { readPlugins, sourceName } from "../../src/extensions/sidebar/plugins.ts";

function folders(t: TestContext, files: Record<string, string | object>) {
    const root = mkdtempSync(join(tmpdir(), "qode-lateral-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const where = { piFolder: join(root, "pi"), project: join(root, "proyecto") };
    mkdirSync(where.piFolder);
    mkdirSync(where.project);
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
    }
    return where;
}

const servers = (mcpServers: object) => ({ mcpServers });

test("junta los servidores globales, los del proyecto y los de extensiones", async (t) => {
    const where = folders(t, {
        "pi/mcp.json": servers({ docs: { command: "x" }, off: { command: "x", enabled: false }, other: { url: "x" } }),
        "proyecto/.pi/mcp.json": servers({
            // Sin decir cómo se conecta, solo ajusta el global.
            off: { enabled: true },
            other: { enabled: false },
            loose: { enabled: true },
            own: { command: "x" },
        }),
    });
    const registered = [{ name: "ext", config: { command: "x" } }] as any;
    assert.deepEqual(await readServers({ ...where, trusted: true }, registered), [
        "ext", "docs", "off", "own",
    ]);
    // Sin confianza en el proyecto, Pi no lee su archivo.
    assert.deepEqual(await readServers({ ...where, trusted: false }, []), ["docs", "other"]);
});

test("un mcp.json dañado o que no existe no rompe nada", async (t) => {
    const where = folders(t, { "pi/mcp.json": "{ esto no", "proyecto/.pi/mcp.json": "[1, null]" });
    assert.deepEqual(await readServers({ ...where, trusted: true }, []), []);
    assert.deepEqual(await readServers({ ...folders(t, {}), trusted: true }, []), []);
});

test("deduce si un servidor está conectado", () => {
    const pi = (tools: string[], pendingOnes: string[]) =>
        ({
            getAllTools: () => [{ name: "read" }, ...tools.map((name) => ({ name: "x", namespace: { name } }))],
            getPendingNamespaces: () => pendingOnes.map((name) => ({ namespace: { name } })),
        }) as any;
    assert.equal(statusOf("mi-docs", pi(["mcp__mi_docs"], [])), "list");
    assert.equal(statusOf("mi-docs", pi([], ["mcp__mi_docs"])), "connecting");
    assert.equal(statusOf("mi-docs", pi([], [])), "down");
    // Las de otro servidor con un nombre parecido no cuentan.
    assert.equal(statusOf("mi", pi(["mcp__mi_docs"], [])), "down");
});

test("lista los plugins una vez, sin los apagados, y marca los que faltan", async (t) => {
    const emptyOne = "export default () => {};";
    const where = folders(t, {
        "pi/extensions/suelta.ts": emptyOne,
        "pi/extensions/carpeta/index.ts": emptyOne,
        "pi/extensions/apagada.ts": emptyOne,
        "pi/settings.json": { packages: ["npm:@qode-prueba/no-instalado@1.0.0"], extensions: ["-extensions/apagada.ts"] },
    });
    assert.deepEqual(await readPlugins({ ...where, trusted: false }), [
        { name: "@qode-prueba/no-instalado", status: "down" },
        { name: "carpeta", status: "list" },
        { name: "suelta", status: "list" },
    ]);
});

test("nombra un paquete por su fuente", () => {
    assert.equal(sourceName("npm:pi-cosas"), "pi-cosas");
    assert.equal(sourceName("npm:@a/cosas@1.2.3"), "@a/cosas");
    assert.equal(sourceName("git:github.com/a/cosas.git@v1"), "cosas");
    assert.equal(sourceName("https://github.com/a/cosas"), "cosas");
    assert.equal(sourceName("../local/mis-cosas/"), "mis-cosas");
});
