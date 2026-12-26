import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { pausar, reanudar, terminar } from "../../src/extensions/processes/control.ts";
import { leerProcesos } from "../../src/extensions/processes/list.ts";
import { entornoDelUsuario, marcar } from "../../src/extensions/processes/marker.ts";
import { sistema } from "../../src/extensions/processes/platforms/index.ts";

// Con procesos de verdad, en el sistema en el que se ejecuten las pruebas.
const suyo = sistema!;
const AQUI = { skip: sistema === undefined };
const WINDOWS = process.platform === "win32";

// Un programa que no acaba, lanzado por otro que escribe el número del suyo.
const HIJO = "setInterval(() => {}, 1000)";
const PADRE = `
    const hijo = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(HIJO)}], { stdio: "ignore" });
    process.on("SIGTERM", () => process.env.TERCO || process.exit());
    console.log(hijo.pid);
    setInterval(() => {}, 1000);
`;

async function lanzar(t: TestContext, { terco = false, proyecto = "/p" } = {}) {
    const env = entornoDelUsuario({ ...process.env, ...(terco && { TERCO: "1" }) }, "/programas");
    // El de un qode ya cerrado: si no, sería un comando sin acabar.
    marcar(env, { qode: 2 ** 30, proyecto });
    const proceso = spawn(process.execPath, ["-e", PADRE], {
        env,
        stdio: ["ignore", "pipe", "ignore"],
        // Con su propio grupo, como los lanza Pi. En Windows abriría una ventana.
        detached: !WINDOWS,
    });
    const pid = proceso.pid!;
    const hijo = Number(await new Promise((resolver) => proceso.stdout.once("data", resolver)));
    t.after(() => {
        for (const uno of [hijo, pid]) {
            try {
                process.kill(uno, "SIGKILL");
            } catch {
                // Ya no está.
            }
        }
    });
    const inicio = (await suyo.estados()).get(pid)!.inicio;
    const comoEstan = async () => {
        await esperar(50);
        const estados = await suyo.estados();
        return [pid, hijo].map((uno) => {
            const estado = estados.get(uno);
            return !estado || estado.acabado ? "acabado" : estado.pausado ? "en pausa" : "en marcha";
        });
    };
    return { quien: { pid, inicio }, comoEstan };
}

test("encuentra un comando con lo que lanzó, en una carpeta con espacios y tildes", AQUI, async (t) => {
    const proyecto = await realpath(await mkdtemp(join(tmpdir(), "qode mi añadido ")));
    t.after(() => rm(proyecto, { recursive: true }));
    const { quien } = await lanzar(t, { proyecto });
    const [uno, ...otros] = await leerProcesos(proyecto, suyo);
    assert.deepEqual(otros, []);
    assert.equal(uno!.pid, quien.pid);
    assert.match(uno!.comando, /^node -e /);
    assert.ok(Math.abs(Date.now() - uno!.desde) < 10_000);
    assert.equal(uno!.pausado, false);
    await pausar(quien, suyo);
    assert.equal((await leerProcesos(proyecto, suyo))[0]!.pausado, true);
});

test("pausa y reanuda el proceso con lo que lanzó", AQUI, async (t) => {
    const { quien, comoEstan } = await lanzar(t);
    assert.equal(await pausar(quien, suyo), true);
    assert.deepEqual(await comoEstan(), ["en pausa", "en pausa"]);
    assert.equal(await reanudar(quien, suyo), true);
    assert.deepEqual(await comoEstan(), ["en marcha", "en marcha"]);
});

test("termina también uno en pausa, y a la fuerza el que no hace caso", AQUI, async (t) => {
    const suave = await lanzar(t);
    await pausar(suave.quien, suyo);
    assert.equal(await terminar(suave.quien, suyo), true);
    assert.deepEqual(await suave.comoEstan(), ["acabado", "acabado"]);

    const terco = await lanzar(t, { terco: true });
    assert.equal(await terminar(terco.quien, suyo, 200), true);
    assert.deepEqual(await terco.comoEstan(), ["acabado", "acabado"]);
});

test("no toca a otro que tenga ahora el mismo número", AQUI, async (t) => {
    const { quien, comoEstan } = await lanzar(t);
    const otro = { ...quien, inicio: quien.inicio - 1 };
    assert.equal(await terminar(otro, suyo, 100), true);
    await pausar(otro, suyo);
    assert.deepEqual(await comoEstan(), ["en marcha", "en marcha"]);
});

test("un bucle lanzado con & sale cuando acaba su comando", { skip: !sistema || WINDOWS }, async (t) => {
    const proyecto = "/p/bucle";
    const env = entornoDelUsuario(process.env, "/programas");
    delete env["PI_SESSION_ID"];
    marcar(env, { qode: process.pid, proyecto });
    // Con node dentro: macOS no enseña las variables de bash.
    const orden = `(while true; do "${process.execPath}" -e "${HIJO}"; done) > /dev/null 2>&1 & echo $!; read x`;
    const shell = spawn("/bin/bash", ["-c", orden], { env, detached: true, stdio: ["pipe", "pipe", "ignore"] });
    const pid = Number(await new Promise((resolver) => shell.stdout.once("data", resolver)));
    t.after(async () => terminar({ pid, inicio: (await suyo.estados()).get(pid)?.inicio ?? 0 }, suyo));
    await esperar(300);
    assert.deepEqual(await leerProcesos(proyecto, suyo), []);
    const fin = new Promise((resolver) => shell.once("exit", resolver));
    shell.stdin.end("\n");
    await fin;
    assert.deepEqual((await leerProcesos(proyecto, suyo)).map((uno) => uno.pid), [pid]);
});
