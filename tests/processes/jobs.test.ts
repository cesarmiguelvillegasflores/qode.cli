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

// A command that ends when the test says so.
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

test("tells how it ended, with the end of the output and all of it in a file", async (t) => {
    const { launch, ends, next } = create(t);
    const output = `\x1b[31m${Array.from({ length: 100 }, (_, i) => `line ${i}`).join("\r\n")}\x1b[0m\n`;
    const command = fake(output);
    const { id, log } = launch(command.execute);
    command.finish(1);
    await next();

    const [end] = ends;
    assert.deepEqual([end!.id, end!.status, end!.code, end!.log], [id, "error", 1, log]);
    assert.equal(end!.output.split("\n").length, 30);
    assert.ok(end!.output.endsWith("line 99"));
    assert.equal(readFileSync(log, "utf8"), output);
    // The output may hold secrets.
    if (process.platform !== "win32") {
        assert.equal(statSync(log).mode & 0o077, 0);
    }
});

test("tells apart the expired deadline, what could not run and what the user ended", async (t) => {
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

test("if the conversation changes they keep running, but no longer notify", async (t) => {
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

test("what ends with nobody listening, as during /reload, arrives later", async (t) => {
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

test("on closing ends those left and deletes their outputs", async (t) => {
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

test("with a real shell returns right away and notifies when done", async (t) => {
    const { launch, ends, next } = create(t);
    launch(createLocalBashOperations().exec, "echo hello; exit 3");
    assert.equal(ends.length, 0);
    await next();
    assert.deepEqual([ends[0]!.status, ends[0]!.code, ends[0]!.output], ["error", 3, "hello"]);
});
