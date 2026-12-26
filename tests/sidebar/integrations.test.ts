import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { readServers } from "../../src/extensions/sidebar/mcp.ts";
import { statusOf } from "../../src/shared/mcp.ts";
import { readPlugins } from "../../src/extensions/sidebar/plugins.ts";
import { sourceName } from "../../src/shared/plugins.ts";

function folders(t: TestContext, files: Record<string, string | object>) {
    const root = mkdtempSync(join(tmpdir(), "qode-lateral-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const where = { piFolder: join(root, "pi"), project: join(root, "project") };
    mkdirSync(where.piFolder);
    mkdirSync(where.project);
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
    }
    return where;
}

const servers = (mcpServers: object) => ({ mcpServers });

test("gathers the global servers, the project's and the extensions'", async (t) => {
    const where = folders(t, {
        "pi/mcp.json": servers({ docs: { command: "x" }, off: { command: "x", enabled: false }, other: { url: "x" } }),
        "project/.pi/mcp.json": servers({
            // Without saying how it connects, it only adjusts the global one.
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
    // Without trust in the project, pi does not read its file.
    assert.deepEqual(await readServers({ ...where, trusted: false }, []), ["docs", "other"]);
});

test("a damaged or missing mcp.json breaks nothing", async (t) => {
    const where = folders(t, { "pi/mcp.json": "{ not this", "project/.pi/mcp.json": "[1, null]" });
    assert.deepEqual(await readServers({ ...where, trusted: true }, []), []);
    assert.deepEqual(await readServers({ ...folders(t, {}), trusted: true }, []), []);
});

test("deduces whether a server is connected", () => {
    const pi = (tools: string[], pendingOnes: string[]) =>
        ({
            getAllTools: () => [{ name: "read" }, ...tools.map((name) => ({ name: "x", namespace: { name } }))],
            getPendingNamespaces: () => pendingOnes.map((name) => ({ namespace: { name } })),
        }) as any;
    assert.equal(statusOf("my-docs", pi(["mcp__my_docs"], [])), "list");
    assert.equal(statusOf("my-docs", pi([], ["mcp__my_docs"])), "connecting");
    assert.equal(statusOf("my-docs", pi([], [])), "down");
    // Those of another server with a similar name do not count.
    assert.equal(statusOf("my", pi(["mcp__my_docs"], [])), "down");
});

test("lists the plugins once, without the disabled ones, and marks the missing ones", async (t) => {
    const emptyOne = "export default () => {};";
    const where = folders(t, {
        "pi/extensions/loose.ts": emptyOne,
        "pi/extensions/folder/index.ts": emptyOne,
        "pi/extensions/disabled.ts": emptyOne,
        "pi/settings.json": { packages: ["npm:@qode-test/not-installed@1.0.0"], extensions: ["-extensions/disabled.ts"] },
    });
    assert.deepEqual(await readPlugins({ ...where, trusted: false }), [
        { name: "@qode-test/not-installed", status: "down" },
        { name: "folder", status: "list" },
        { name: "loose", status: "list" },
    ]);
});

test("names a package by its source", () => {
    assert.equal(sourceName("npm:pi-things"), "pi-things");
    assert.equal(sourceName("npm:@a/things@1.2.3"), "@a/things");
    assert.equal(sourceName("git:github.com/a/things.git@v1"), "things");
    assert.equal(sourceName("https://github.com/a/things"), "things");
    assert.equal(sourceName("../local/my-things/"), "my-things");
});
