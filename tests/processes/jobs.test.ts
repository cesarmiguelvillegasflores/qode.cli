import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { createLocalBashOperations } from "@earendil-works/pi-coding-agent";
import { Jobs } from "../../src/extensions/processes/jobs.ts";
import type { Assignment, JobEnd } from "../../src/extensions/processes/jobs.ts";

type Run = Assignment["execute"];

function create(t: TestContext) {
    const jobs = new Jobs();
    t.after(() => jobs.close());
    const ends: JobEnd[] = [];
    let announce: (() => void) | undefined;
    jobs.listen((end) => {
        ends.push(end);
        announce?.();
    });
    const launch = (execute: Run, command = "npm test") =>
        jobs.launch({ command, shellCommand: command, folder: process.cwd(), environment: () => process.env, execute });
    const next = () => new Promise<void>((ready) => (announce = ready));
    return { jobs, ends, launch, next };
}

// Un comando que acaba cuando lo dice la prueba.
function fake(output = "") {
    let finish!: (exitCode: number) => void;
    let fail!: (error: Error) => void;
    let signalFlag: AbortSignal | undefined;
    const execute: Run = (_order, _folder, { onData, signal }) => {
        signalFlag = signal;
        onData(Buffer.from(output));
        return new Promise((resolve, reject) => {
            finish = (exitCode) => resolve({ exitCode });
            fail = reject;
        });
    };
    return { execute, finish: (code = 0) => finish(code), fail: (m: string) => fail(new Error(m)), signalFlag: () => signalFlag };
}

test("cuenta cómo acabó, con el final de la salida y toda en un archivo", async (t) => {
    const { launch, ends, next } = create(t);
    const output = `\x1b[31m${Array.from({ length: 100 }, (_, i) => `línea ${i}`).join("\r\n")}\x1b[0m\n`;
    const command = fake(output);
    const { id, log } = launch(command.execute);
    command.finish(1);
    await next();

    const [end] = ends;
    assert.deepEqual([end!.id, end!.status, end!.code, end!.log], [id, "error", 1, log]);
    assert.equal(end!.output.split("\n").length, 30);
    assert.ok(end!.output.endsWith("línea 99"));
    assert.equal(readFileSync(log, "utf8"), output);
    // La salida puede tener claves.
    if (process.platform !== "win32") {
        assert.equal(statSync(log).mode & 0o077, 0);
    }
});

test("distingue el plazo vencido, lo que no se pudo ejecutar y lo que terminó el usuario", async (t) => {
    const { jobs, launch, ends, next } = create(t);

    const slow = fake();
    launch(slow.execute);
    slow.fail("timeout:5");
    await next();

    const broken = fake();
    launch(broken.execute);
    broken.fail("Working directory does not exist");
    await next();

    const halted = fake();
    jobs.stop(launch(halted.execute).id);
    halted.finish(143);
    await next();

    assert.deepEqual(
        ends.map(({ status, code, output }) => [status, code, output]),
        [["deadline", undefined, ""], ["error", undefined, "Working directory does not exist"], ["stopped", 143, ""]],
    );
});

test("si se cambia de conversación siguen en marcha, pero ya no avisan", async (t) => {
    const { jobs, launch, ends, next } = create(t);
    const old = fake();
    launch(old.execute);
    jobs.forget();
    const added = fake();
    launch(added.execute);
    assert.equal(old.signalFlag()!.aborted, false);
    old.finish();
    added.finish();
    await next();
    await new Promise((ready) => setTimeout(ready, 20));
    assert.deepEqual(ends.map(({ id }) => id), [2]);
});

test("lo que acaba sin nadie escuchando, como en /reload, llega después", async (t) => {
    const { jobs, launch } = create(t);
    jobs.listen(undefined);
    const command = fake();
    launch(command.execute);
    command.finish();
    await new Promise((ready) => setTimeout(ready, 20));
    const ends: JobEnd[] = [];
    jobs.listen((end) => ends.push(end));
    assert.deepEqual(ends.map(({ status }) => status), ["ok"]);
});

test("al cerrar termina los que quedan y borra sus salidas", async (t) => {
    const { jobs, launch, ends } = create(t);
    const command = fake();
    const { log } = launch(command.execute);
    jobs.close();
    assert.equal(command.signalFlag()!.aborted, true);
    command.fail("aborted");
    await new Promise((ready) => setTimeout(ready, 20));
    assert.deepEqual(ends, []);
    assert.equal(existsSync(log), false);
});

test("con un shell de verdad devuelve enseguida y avisa al terminar", async (t) => {
    const { launch, ends, next } = create(t);
    launch(createLocalBashOperations().exec, "echo hola; exit 3");
    assert.equal(ends.length, 0);
    await next();
    assert.deepEqual([ends[0]!.status, ends[0]!.code, ends[0]!.output], ["error", 3, "hola"]);
});
