import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { pausar, reanudar, terminar } from "../../src/extensiones/procesos/control.ts";
import { leerEstados } from "../../src/extensiones/procesos/lista.ts";

const LINUX = { skip: process.platform !== "linux" };

// Un shell con un hijo, como npm con su servidor.
async function lanzar(t: TestContext, antes = "") {
    const proceso = spawn("bash", ["-c", `${antes} sleep 53 & echo $!; wait; wait`], { stdio: ["ignore", "pipe", "ignore"] });
    const hijo = Number(await new Promise((resolver) => proceso.stdout.once("data", resolver)));
    const pid = proceso.pid!;
    t.after(() => {
        for (const uno of [hijo, pid]) {
            try {
                process.kill(uno, "SIGKILL");
            } catch {
                // Ya no está.
            }
        }
    });
    const inicio = (await leerEstados()).get(pid)!.inicio;
    const letras = async () => {
        await esperar(30);
        const estados = await leerEstados();
        return [pid, hijo].map((uno) => estados.get(uno)?.letra);
    };
    return { quien: { pid, inicio }, letras };
}

test("pausa y reanuda el proceso con lo que lanzó", LINUX, async (t) => {
    const { quien, letras } = await lanzar(t);
    assert.equal(await pausar(quien), true);
    assert.deepEqual(await letras(), ["T", "T"]);
    assert.equal(await reanudar(quien), true);
    assert.deepEqual(await letras(), ["S", "S"]);
});

test("termina también uno en pausa, y a la fuerza el que no hace caso", LINUX, async (t) => {
    const suave = await lanzar(t);
    await pausar(suave.quien);
    assert.equal(await terminar(suave.quien), true);
    assert.ok((await suave.letras()).every((letra) => letra === undefined || letra === "Z"));

    const terco = await lanzar(t, "trap '' TERM;");
    assert.equal(await terminar(terco.quien, 200), true);
    assert.ok((await terco.letras()).every((letra) => letra === undefined || letra === "Z"));
});

test("no toca a otro que tenga ahora el mismo número", LINUX, async (t) => {
    const { quien, letras } = await lanzar(t);
    const otro = { ...quien, inicio: quien.inicio - 1 };
    assert.equal(await terminar(otro, 100), true);
    await pausar(otro);
    assert.deepEqual(await letras(), ["S", "S"]);
});
