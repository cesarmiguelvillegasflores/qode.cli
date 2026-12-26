import assert from "node:assert/strict";
import { chmodSync, lstatSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { guardar, leer } from "../../../src/comun/editor/disco.ts";

function carpeta(t: TestContext) {
    const ruta = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(ruta, { recursive: true, force: true }));
    return ruta;
}

async function abrir(ruta: string) {
    const leido = await leer(ruta);
    assert.ok("bytes" in leido);
    return leido;
}

test("dice por qué no se puede abrir", async (t) => {
    const dir = carpeta(t);
    const motivo = async (nombre: string, contenido?: string | Buffer) => {
        const ruta = join(dir, nombre);
        if (contenido !== undefined) {
            writeFileSync(ruta, contenido);
        }
        const leido = await leer(ruta);
        return "motivo" in leido ? leido.motivo : undefined;
    };
    assert.equal(await motivo("nada"), "noExiste");
    assert.equal(await motivo("."), "noEsArchivo");
    assert.equal(await motivo("bin", Buffer.from([1, 0, 2])), "binario");
    assert.equal(await motivo("latin1", Buffer.from("ñ", "latin1")), "codificacion");
    assert.equal(await motivo("grande", "a\n".repeat(600_000)), "grande");
    assert.equal(await motivo("min.js", "a".repeat(20_000)), "lineaLarga");
    assert.equal(await motivo("vacio", ""), undefined);
});

test("guarda en el mismo archivo: conserva los permisos y el enlace", async (t) => {
    const dir = carpeta(t);
    const real = join(dir, "real");
    const enlace = join(dir, "enlace");
    writeFileSync(real, "\ufeffuno\r\n");
    chmodSync(real, 0o755);
    symlinkSync(real, enlace);
    const { contenido, bytes } = await abrir(enlace);
    assert.equal((await guardar(enlace, `${contenido}dos`, bytes)).tipo, "guardado");
    assert.equal(readFileSync(real, "utf8"), "\ufeffuno\r\ndos");
    // Windows no tiene permiso de ejecución.
    if (process.platform !== "win32") {
        assert.equal(statSync(real).mode & 0o777, 0o755);
    }
    assert.ok(lstatSync(enlace).isSymbolicLink());
});

test("no pisa lo que otro cambió o borró, salvo que se lo pidan", async (t) => {
    const ruta = join(carpeta(t), "a");
    writeFileSync(ruta, "uno");
    const { bytes } = await abrir(ruta);
    writeFileSync(ruta, "otro");
    assert.equal((await guardar(ruta, "mio", bytes)).tipo, "cambiado");
    assert.equal(readFileSync(ruta, "utf8"), "otro");
    assert.equal((await guardar(ruta, "mio", bytes, true)).tipo, "guardado");
    assert.equal(readFileSync(ruta, "utf8"), "mio");
    unlinkSync(ruta);
    assert.equal((await guardar(ruta, "mio", bytes)).tipo, "cambiado");
});

test("sin permiso de escritura lo dice y no pierde nada", { skip: process.getuid?.() === 0 }, async (t) => {
    const ruta = join(carpeta(t), "a");
    writeFileSync(ruta, "uno");
    chmodSync(ruta, 0o444);
    const { bytes } = await abrir(ruta);
    assert.equal((await guardar(ruta, "dos", bytes)).tipo, "error");
    assert.equal(readFileSync(ruta, "utf8"), "uno");
});
