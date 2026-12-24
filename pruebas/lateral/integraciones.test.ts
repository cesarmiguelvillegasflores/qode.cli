import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { estadoDe, leerServidores } from "../../src/extensiones/lateral/mcp.ts";
import { leerPlugins, nombreDeFuente } from "../../src/extensiones/lateral/plugins.ts";

function carpetas(t: TestContext, archivos: Record<string, string | object>) {
    const raiz = mkdtempSync(join(tmpdir(), "qode-lateral-"));
    t.after(() => rmSync(raiz, { recursive: true, force: true }));
    const donde = { carpetaPi: join(raiz, "pi"), proyecto: join(raiz, "proyecto") };
    mkdirSync(donde.carpetaPi);
    mkdirSync(donde.proyecto);
    for (const [ruta, contenido] of Object.entries(archivos)) {
        mkdirSync(dirname(join(raiz, ruta)), { recursive: true });
        writeFileSync(join(raiz, ruta), typeof contenido === "string" ? contenido : JSON.stringify(contenido));
    }
    return donde;
}

const servidores = (mcpServers: object) => ({ mcpServers });

test("junta los servidores globales, los del proyecto y los de extensiones", async (t) => {
    const donde = carpetas(t, {
        "pi/mcp.json": servidores({ docs: { command: "x" }, apagado: { command: "x", enabled: false }, otro: { url: "x" } }),
        "proyecto/.pi/mcp.json": servidores({
            // Sin decir cómo se conecta, solo ajusta el global.
            apagado: { enabled: true },
            otro: { enabled: false },
            suelto: { enabled: true },
            propio: { command: "x" },
        }),
    });
    const registrados = [{ name: "ext", config: { command: "x" } }] as any;
    assert.deepEqual(await leerServidores({ ...donde, confiado: true }, registrados), [
        "ext", "docs", "apagado", "propio",
    ]);
    // Sin confianza en el proyecto, Pi no lee su archivo.
    assert.deepEqual(await leerServidores({ ...donde, confiado: false }, []), ["docs", "otro"]);
});

test("un mcp.json dañado o que no existe no rompe nada", async (t) => {
    const donde = carpetas(t, { "pi/mcp.json": "{ esto no", "proyecto/.pi/mcp.json": "[1, null]" });
    assert.deepEqual(await leerServidores({ ...donde, confiado: true }, []), []);
    assert.deepEqual(await leerServidores({ ...carpetas(t, {}), confiado: true }, []), []);
});

test("deduce si un servidor está conectado", () => {
    const pi = (herramientas: string[], pendientes: string[]) =>
        ({
            getAllTools: () => [{ name: "read" }, ...herramientas.map((name) => ({ name: "x", namespace: { name } }))],
            getPendingNamespaces: () => pendientes.map((name) => ({ namespace: { name } })),
        }) as any;
    assert.equal(estadoDe("mi-docs", pi(["mcp__mi_docs"], [])), "lista");
    assert.equal(estadoDe("mi-docs", pi([], ["mcp__mi_docs"])), "conectando");
    assert.equal(estadoDe("mi-docs", pi([], [])), "caida");
    // Las de otro servidor con un nombre parecido no cuentan.
    assert.equal(estadoDe("mi", pi(["mcp__mi_docs"], [])), "caida");
});

test("lista los plugins una vez, sin los apagados, y marca los que faltan", async (t) => {
    const vacia = "export default () => {};";
    const donde = carpetas(t, {
        "pi/extensions/suelta.ts": vacia,
        "pi/extensions/carpeta/index.ts": vacia,
        "pi/extensions/apagada.ts": vacia,
        "pi/settings.json": { packages: ["npm:@qode-prueba/no-instalado@1.0.0"], extensions: ["-extensions/apagada.ts"] },
    });
    assert.deepEqual(await leerPlugins({ ...donde, confiado: false }), [
        { nombre: "@qode-prueba/no-instalado", estado: "caida" },
        { nombre: "carpeta", estado: "lista" },
        { nombre: "suelta", estado: "lista" },
    ]);
});

test("nombra un paquete por su fuente", () => {
    assert.equal(nombreDeFuente("npm:pi-cosas"), "pi-cosas");
    assert.equal(nombreDeFuente("npm:@a/cosas@1.2.3"), "@a/cosas");
    assert.equal(nombreDeFuente("git:github.com/a/cosas.git@v1"), "cosas");
    assert.equal(nombreDeFuente("https://github.com/a/cosas"), "cosas");
    assert.equal(nombreDeFuente("../local/mis-cosas/"), "mis-cosas");
});
