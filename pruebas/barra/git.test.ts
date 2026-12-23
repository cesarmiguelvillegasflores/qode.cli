import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { promisify } from "node:util";
import { contarLineas, leerNumstat, ultimoCambio } from "../../src/extensiones/barra/git.ts";
import { leerRama } from "../../src/comun/git.ts";
import type { Ejecutar } from "../../src/comun/git.ts";

const ejecutarArchivo = promisify(execFile);

// Como pi.exec: devuelve el código en vez de fallar.
const ejecutar: Ejecutar = async (comando, args, { cwd }) => {
    try {
        const { stdout } = await ejecutarArchivo(comando, args, { cwd });
        return { code: 0, stdout };
    } catch (error) {
        return { code: (error as { code?: number }).code ?? 1, stdout: "" };
    }
};

async function crearRepositorio(t: TestContext, conCommit = true) {
    const raiz = realpathSync(mkdtempSync(join(tmpdir(), "qode-git-")));
    t.after(() => rmSync(raiz, { recursive: true }));
    const git = (...args: string[]) => ejecutarArchivo("git", args, { cwd: raiz });

    await git("init", "-q", "-b", "principal");
    await git("config", "user.email", "prueba@example.com");
    await git("config", "user.name", "Prueba");
    mkdirSync(join(raiz, "src"));
    writeFileSync(join(raiz, "src/a.ts"), "uno\ndos\ntres\n");
    writeFileSync(join(raiz, "b.ts"), "b\n");
    writeFileSync(join(raiz, ".gitignore"), "ignorado.ts\n");
    if (conCommit) {
        await git("add", ".");
        await git("commit", "-q", "-m", "inicio");
    }
    return { raiz, git };
}

// Fija la fecha de modificación para no depender de la velocidad del disco.
function tocar(archivo: string, segundos: number) {
    utimesSync(archivo, segundos, segundos);
}

test("lee el numstat de git", () => {
    assert.deepEqual(leerNumstat("3\t1\tsrc/a.ts\0-\t-\tfoto.png\0"), [
        { ruta: "src/a.ts", agregadas: 3, borradas: 1 },
        { ruta: "foto.png" },
    ]);
    assert.deepEqual(leerNumstat(""), []);
});

test("cuenta las líneas como git", () => {
    assert.equal(contarLineas(Buffer.from("")), 0);
    assert.equal(contarLineas(Buffer.from("a")), 1);
    assert.equal(contarLineas(Buffer.from("a\nb\n")), 2);
    assert.equal(contarLineas(Buffer.from("a\nb")), 2);
});

test("lee la rama", async (t) => {
    const { raiz, git } = await crearRepositorio(t);
    assert.equal(await leerRama(ejecutar, raiz), "principal");

    // Con HEAD separado no hay rama.
    await git("checkout", "-q", "--detach");
    assert.equal(await leerRama(ejecutar, raiz), undefined);
});

test("sin cambios o sin git no hay archivo", async (t) => {
    const { raiz } = await crearRepositorio(t);
    assert.equal(await ultimoCambio(ejecutar, raiz), undefined);

    const fuera = realpathSync(mkdtempSync(join(tmpdir(), "qode-sin-git-")));
    t.after(() => rmSync(fuera, { recursive: true }));
    assert.equal(await ultimoCambio(ejecutar, fuera), undefined);
    assert.equal(await leerRama(ejecutar, fuera), undefined);
});

test("elige el último archivo modificado, con sus líneas", async (t) => {
    const { raiz } = await crearRepositorio(t);
    writeFileSync(join(raiz, "src/a.ts"), "uno\nDOS\ntres\ncuatro\n");
    writeFileSync(join(raiz, "b.ts"), "");
    tocar(join(raiz, "src/a.ts"), 2000);
    tocar(join(raiz, "b.ts"), 1000);
    assert.deepEqual(await ultimoCambio(ejecutar, raiz), {
        ruta: join("src", "a.ts"),
        agregadas: 2,
        borradas: 1,
    });

    tocar(join(raiz, "b.ts"), 3000);
    assert.deepEqual(await ultimoCambio(ejecutar, raiz), {
        ruta: "b.ts",
        agregadas: 0,
        borradas: 1,
    });
});

test("cuenta entero un archivo nuevo e ignora los de .gitignore", async (t) => {
    const { raiz } = await crearRepositorio(t);
    writeFileSync(join(raiz, "nuevo.ts"), "a\nb\nc");
    writeFileSync(join(raiz, "ignorado.ts"), "x\n");
    writeFileSync(join(raiz, "binario.bin"), Buffer.from([1, 0, 2]));
    tocar(join(raiz, "nuevo.ts"), 2000);
    tocar(join(raiz, "binario.bin"), 1000);
    tocar(join(raiz, "ignorado.ts"), 3000);
    assert.deepEqual(await ultimoCambio(ejecutar, raiz), {
        ruta: "nuevo.ts",
        agregadas: 3,
        borradas: undefined,
    });

    // Un binario se muestra sin números.
    tocar(join(raiz, "binario.bin"), 4000);
    assert.deepEqual(await ultimoCambio(ejecutar, raiz), {
        ruta: "binario.bin",
        agregadas: undefined,
        borradas: undefined,
    });
});

test("da la ruta relativa a la carpeta, aunque llegue por un enlace", async (t) => {
    const { raiz } = await crearRepositorio(t);
    writeFileSync(join(raiz, "b.ts"), "b\nc\n");
    const enlace = `${raiz}-enlace`;
    symlinkSync(join(raiz, "src"), enlace);
    t.after(() => rmSync(enlace));

    assert.equal((await ultimoCambio(ejecutar, join(raiz, "src")))?.ruta, join("..", "b.ts"));
    assert.equal((await ultimoCambio(ejecutar, enlace))?.ruta, join("..", "b.ts"));
});

test("funciona en un repositorio sin commits", async (t) => {
    const { raiz, git } = await crearRepositorio(t, false);
    await git("add", "src/a.ts");
    tocar(join(raiz, "src/a.ts"), 3000);
    tocar(join(raiz, "b.ts"), 1000);
    tocar(join(raiz, ".gitignore"), 1000);
    assert.deepEqual(await ultimoCambio(ejecutar, raiz), {
        ruta: join("src", "a.ts"),
        agregadas: 3,
        borradas: 0,
    });
    assert.equal(await leerRama(ejecutar, raiz), "principal");
});
