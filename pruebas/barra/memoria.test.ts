import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { crearMemoria, leerRecuerdos } from "../../src/extensiones/barra/memoria.ts";

const CINCO_HORAS = { ventanas: [{ nombre: "5h", porcentaje: 30, reinicio: 1_000 }] };

async function conCarpeta(prueba: (archivo: string) => Promise<void>) {
    const carpeta = await mkdtemp(join(tmpdir(), "qode-uso-"));
    try {
        await prueba(join(carpeta, "agente", "qode-uso.json"));
    } finally {
        await rm(carpeta, { recursive: true, force: true });
    }
}

test("sin archivo, la memoria vive solo en el proceso", async () => {
    const memoria = crearMemoria();
    assert.equal(memoria.recordar("anthropic"), undefined);
    await memoria.guardar("anthropic", CINCO_HORAS, 5);
    await memoria.actualizar();
    assert.deepEqual(memoria.recordar("anthropic"), { uso: CINCO_HORAS, cuando: 5 });
});

test("otra ventana de qode ve lo que se guardó, creando la carpeta", async () => {
    await conCarpeta(async (archivo) => {
        const una = crearMemoria(() => archivo);
        const otra = crearMemoria(() => archivo);
        await una.guardar("anthropic", CINCO_HORAS, 5);

        await otra.actualizar();
        assert.deepEqual(otra.recordar("anthropic"), { uso: CINCO_HORAS, cuando: 5 });
    });
});

test("al guardar conserva los planes de otras ventanas y lo más nuevo de cada uno", async () => {
    await conCarpeta(async (archivo) => {
        const una = crearMemoria(() => archivo);
        const otra = crearMemoria(() => archivo);
        await una.guardar("openrouter", { gastado: 2 }, 10);
        await otra.guardar("anthropic", CINCO_HORAS, 20);
        // Un dato viejo no pisa al nuevo de la otra ventana.
        await una.guardar("anthropic", { gastado: 9 }, 15);

        const guardado = leerRecuerdos(await readFile(archivo, "utf8"));
        assert.deepEqual(Object.fromEntries(guardado), {
            openrouter: { uso: { gastado: 2 }, cuando: 10 },
            anthropic: { uso: CINCO_HORAS, cuando: 20 },
        });
    });
});

test("un archivo dañado o con datos raros no rompe nada", async () => {
    await conCarpeta(async (archivo) => {
        const memoria = crearMemoria(() => archivo);
        await memoria.actualizar();
        assert.equal(memoria.recordar("anthropic"), undefined);

        await memoria.guardar("anthropic", CINCO_HORAS, 5);
        await writeFile(archivo, "{no es json");
        await memoria.actualizar();
        assert.deepEqual(memoria.recordar("anthropic"), { uso: CINCO_HORAS, cuando: 5 });
    });

    assert.deepEqual(leerRecuerdos("[]").size, 0);
    assert.deepEqual(
        Object.fromEntries(
            leerRecuerdos(
                JSON.stringify({
                    bien: { uso: { ventanas: [{ porcentaje: 1 }] }, cuando: 1 },
                    sinCuando: { uso: { gastado: 1 } },
                    ventanaMala: { uso: { ventanas: [{ porcentaje: "1" }] }, cuando: 1 },
                    nada: null,
                }),
            ),
        ),
        { bien: { uso: { ventanas: [{ porcentaje: 1 }] }, cuando: 1 } },
    );
});
