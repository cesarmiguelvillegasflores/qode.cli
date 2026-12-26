import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { pause, resume, terminate } from "../../src/extensions/processes/control.ts";
import { readProcesses } from "../../src/extensions/processes/list.ts";
import { userEnvironment, mark } from "../../src/extensions/processes/marker.ts";
import { system } from "../../src/extensions/processes/platforms/index.ts";

// Con procesos de verdad, en el sistema en el que se ejecuten las pruebas.
const theirs = system!;
const HERE = { skip: system === undefined };
const WINDOWS = process.platform === "win32";

// Un programa que no acaba, lanzado por otro que escribe el número del suyo.
const CHILD = "setInterval(() => {}, 1000)";
const PARENT = `
    const hijo = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(CHILD)}], { stdio: "ignore" });
    process.on("SIGTERM", () => process.env.TERCO || process.exit());
    console.log(hijo.pid);
    setInterval(() => {}, 1000);
`;

async function launch(t: TestContext, { stubborn = false, project = "/p" } = {}) {
    const env = userEnvironment({ ...process.env, ...(stubborn && { STUBBORN: "1" }) }, "/programas");
    // El de un qode ya cerrado: si no, sería un comando sin acabar.
    mark(env, { qode: 2 ** 30, project });
    const proc = spawn(process.execPath, ["-e", PARENT], {
        env,
        stdio: ["ignore", "pipe", "ignore"],
        // Con su propio grupo, como los lanza Pi. En Windows abriría una ventana.
        detached: !WINDOWS,
    });
    const pid = proc.pid!;
    const child = Number(await new Promise((resolveIt) => proc.stdout.once("data", resolveIt)));
    t.after(() => {
        for (const oneItem of [child, pid]) {
            try {
                process.kill(oneItem, "SIGKILL");
            } catch {
                // Ya no está.
            }
        }
    });
    const start = (await theirs.statuses()).get(pid)!.start;
    const asTheyAre = async () => {
        await wait(50);
        const statuses = await theirs.statuses();
        return [pid, child].map((oneItem) => {
            const status = statuses.get(oneItem);
            return !status || status.finished ? "acabado" : status.isPaused ? "en pausa" : "en marcha";
        });
    };
    return { who: { pid, start }, asTheyAre };
}

test("encuentra un comando con lo que lanzó, en una carpeta con espacios y tildes", HERE, async (t) => {
    const project = await realpath(await mkdtemp(join(tmpdir(), "qode mi añadido ")));
    t.after(() => rm(project, { recursive: true }));
    const { who } = await launch(t, { project });
    const [oneItem, ...others] = await readProcesses(project, theirs);
    assert.deepEqual(others, []);
    assert.equal(oneItem!.pid, who.pid);
    assert.match(oneItem!.command, /^node -e /);
    assert.ok(Math.abs(Date.now() - oneItem!.from) < 10_000);
    assert.equal(oneItem!.isPaused, false);
    await pause(who, theirs);
    assert.equal((await readProcesses(project, theirs))[0]!.isPaused, true);
});

test("pausa y reanuda el proceso con lo que lanzó", HERE, async (t) => {
    const { who, asTheyAre } = await launch(t);
    assert.equal(await pause(who, theirs), true);
    assert.deepEqual(await asTheyAre(), ["en pausa", "en pausa"]);
    assert.equal(await resume(who, theirs), true);
    assert.deepEqual(await asTheyAre(), ["en marcha", "en marcha"]);
});

test("termina también uno en pausa, y a la fuerza el que no hace caso", HERE, async (t) => {
    const soft = await launch(t);
    await pause(soft.who, theirs);
    assert.equal(await terminate(soft.who, theirs), true);
    assert.deepEqual(await soft.asTheyAre(), ["acabado", "acabado"]);

    const stubborn = await launch(t, { stubborn: true });
    assert.equal(await terminate(stubborn.who, theirs, 200), true);
    assert.deepEqual(await stubborn.asTheyAre(), ["acabado", "acabado"]);
});

test("no toca a otro que tenga ahora el mismo número", HERE, async (t) => {
    const { who, asTheyAre } = await launch(t);
    const other = { ...who, start: who.start - 1 };
    assert.equal(await terminate(other, theirs, 100), true);
    await pause(other, theirs);
    assert.deepEqual(await asTheyAre(), ["en marcha", "en marcha"]);
});

test("un bucle lanzado con & sale cuando acaba su comando", { skip: !system || WINDOWS }, async (t) => {
    const project = "/p/bucle";
    const env = userEnvironment(process.env, "/programas");
    delete env["PI_SESSION_ID"];
    mark(env, { qode: process.pid, project });
    // Con node dentro: macOS no enseña las variables de bash.
    const shellCommand = `(while true; do "${process.execPath}" -e "${CHILD}"; done) > /dev/null 2>&1 & echo $!; read x`;
    const shell = spawn("/bin/bash", ["-c", shellCommand], { env, detached: true, stdio: ["pipe", "pipe", "ignore"] });
    const pid = Number(await new Promise((resolveIt) => shell.stdout.once("data", resolveIt)));
    t.after(async () => terminate({ pid, start: (await theirs.statuses()).get(pid)?.start ?? 0 }, theirs));
    await wait(300);
    assert.deepEqual(await readProcesses(project, theirs), []);
    const end = new Promise((resolveIt) => shell.once("exit", resolveIt));
    shell.stdin.end("\n");
    await end;
    assert.deepEqual((await readProcesses(project, theirs)).map((oneItem) => oneItem.pid), [pid]);
});
