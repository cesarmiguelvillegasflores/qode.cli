import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { createLocalBashOperations } from "@earendil-works/pi-coding-agent";
import { Trabajos } from "../../src/extensiones/procesos/trabajos.ts";
import type { Encargo, Fin } from "../../src/extensiones/procesos/trabajos.ts";

type Ejecutar = Encargo["ejecutar"];

function crear(t: TestContext) {
    const trabajos = new Trabajos();
    t.after(() => trabajos.cerrar());
    const fines: Fin[] = [];
    let avisar: (() => void) | undefined;
    trabajos.escuchar((fin) => {
        fines.push(fin);
        avisar?.();
    });
    const lanzar = (ejecutar: Ejecutar, comando = "npm test") =>
        trabajos.lanzar({ comando, orden: comando, carpeta: process.cwd(), entorno: () => process.env, ejecutar });
    const siguiente = () => new Promise<void>((listo) => (avisar = listo));
    return { trabajos, fines, lanzar, siguiente };
}

// Un comando que acaba cuando lo dice la prueba.
function falso(salida = "") {
    let acabar!: (exitCode: number) => void;
    let fallar!: (error: Error) => void;
    let senal: AbortSignal | undefined;
    const ejecutar: Ejecutar = (_orden, _carpeta, { onData, signal }) => {
        senal = signal;
        onData(Buffer.from(salida));
        return new Promise((resolve, reject) => {
            acabar = (exitCode) => resolve({ exitCode });
            fallar = reject;
        });
    };
    return { ejecutar, acabar: (codigo = 0) => acabar(codigo), fallar: (m: string) => fallar(new Error(m)), senal: () => senal };
}

test("cuenta cómo acabó, con el final de la salida y toda en un archivo", async (t) => {
    const { lanzar, fines, siguiente } = crear(t);
    const salida = `\x1b[31m${Array.from({ length: 100 }, (_, i) => `línea ${i}`).join("\r\n")}\x1b[0m\n`;
    const comando = falso(salida);
    const { id, registro } = lanzar(comando.ejecutar);
    comando.acabar(1);
    await siguiente();

    const [fin] = fines;
    assert.deepEqual([fin!.id, fin!.estado, fin!.codigo, fin!.registro], [id, "error", 1, registro]);
    assert.equal(fin!.salida.split("\n").length, 30);
    assert.ok(fin!.salida.endsWith("línea 99"));
    assert.equal(readFileSync(registro, "utf8"), salida);
    // La salida puede tener claves.
    if (process.platform !== "win32") {
        assert.equal(statSync(registro).mode & 0o077, 0);
    }
});

test("distingue el plazo vencido, lo que no se pudo ejecutar y lo que terminó el usuario", async (t) => {
    const { trabajos, lanzar, fines, siguiente } = crear(t);

    const lento = falso();
    lanzar(lento.ejecutar);
    lento.fallar("timeout:5");
    await siguiente();

    const roto = falso();
    lanzar(roto.ejecutar);
    roto.fallar("Working directory does not exist");
    await siguiente();

    const parado = falso();
    trabajos.detener(lanzar(parado.ejecutar).id);
    parado.acabar(143);
    await siguiente();

    assert.deepEqual(
        fines.map(({ estado, codigo, salida }) => [estado, codigo, salida]),
        [["plazo", undefined, ""], ["error", undefined, "Working directory does not exist"], ["detenido", 143, ""]],
    );
});

test("si se cambia de conversación siguen en marcha, pero ya no avisan", async (t) => {
    const { trabajos, lanzar, fines, siguiente } = crear(t);
    const viejo = falso();
    lanzar(viejo.ejecutar);
    trabajos.olvidar();
    const nuevo = falso();
    lanzar(nuevo.ejecutar);
    assert.equal(viejo.senal()!.aborted, false);
    viejo.acabar();
    nuevo.acabar();
    await siguiente();
    await new Promise((listo) => setTimeout(listo, 20));
    assert.deepEqual(fines.map(({ id }) => id), [2]);
});

test("lo que acaba sin nadie escuchando, como en /reload, llega después", async (t) => {
    const { trabajos, lanzar } = crear(t);
    trabajos.escuchar(undefined);
    const comando = falso();
    lanzar(comando.ejecutar);
    comando.acabar();
    await new Promise((listo) => setTimeout(listo, 20));
    const fines: Fin[] = [];
    trabajos.escuchar((fin) => fines.push(fin));
    assert.deepEqual(fines.map(({ estado }) => estado), ["bien"]);
});

test("al cerrar termina los que quedan y borra sus salidas", async (t) => {
    const { trabajos, lanzar, fines } = crear(t);
    const comando = falso();
    const { registro } = lanzar(comando.ejecutar);
    trabajos.cerrar();
    assert.equal(comando.senal()!.aborted, true);
    comando.fallar("aborted");
    await new Promise((listo) => setTimeout(listo, 20));
    assert.deepEqual(fines, []);
    assert.equal(existsSync(registro), false);
});

test("con un shell de verdad devuelve enseguida y avisa al terminar", async (t) => {
    const { lanzar, fines, siguiente } = crear(t);
    lanzar(createLocalBashOperations().exec, "echo hola; exit 3");
    assert.equal(fines.length, 0);
    await siguiente();
    assert.deepEqual([fines[0]!.estado, fines[0]!.codigo, fines[0]!.salida], ["error", 3, "hola"]);
});
