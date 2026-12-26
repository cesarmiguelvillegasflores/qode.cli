import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { REPOSITORY_EVENT } from "../../src/shared/git.ts";
import { changes } from "../../src/extensions/changes/index.ts";
import { canBeCreated } from "../../src/extensions/changes/repository.ts";
import { texts } from "../../src/extensions/changes/texts.ts";

function folder(t: TestContext) {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

// Pide los cambios en una carpeta y responde a la oferta.
async function ask(cwd: string, reply: string | undefined, { mode = "tui", fails = false } = {}) {
    let handler: any;
    const notices: string[] = [];
    const questions: string[] = [];
    const emitted: unknown[] = [];
    changes({
        on() {},
        events: { on() {}, emit: (event: string, datum: unknown) => emitted.push([event, datum]) },
        registerCommand: (_n: string, options: any) => (handler = options.handler),
        exec: (command: string, args: string[], { cwd }: { cwd: string }) =>
            new Promise((resolveIt) => {
                if (fails && args[0] === "init") {
                    resolveIt({ code: 1, stdout: "" });
                    return;
                }
                // Sin entrada, como el de pi: `hash-object --stdin` la espera.
                execFile(command, args, { cwd }, (error, stdout) =>
                    resolveIt({ code: error ? 1 : 0, stdout }),
                ).stdin?.end();
            }),
    } as unknown as ExtensionAPI);
    await handler("", {
        cwd,
        mode,
        ui: {
            notify: (text: string) => notices.push(text),
            select: async (title: string) => (questions.push(title), reply),
        },
    });
    return { notices, questions, emitted };
}

test("crea el repositorio solo si se elige", async (t) => {
    const dir = folder(t);
    for (const reply of [undefined, texts().doNotCreateRepo]) {
        const { questions } = await ask(dir, reply);
        assert.equal(questions.length, 1);
        assert.equal(existsSync(join(dir, ".git")), false);
    }
    const { notices, emitted } = await ask(dir, texts().createRepo);
    assert.deepEqual(emitted, [[REPOSITORY_EVENT, dir]]);
    assert.equal(existsSync(join(dir, ".git")), true);
    assert.deepEqual(notices, [texts().repoCreated, texts().noChanges]);
    // Ya no se ofrece.
    assert.deepEqual((await ask(dir, undefined)).questions, []);
});

test("si git falla lo dice, y fuera de la interfaz no pregunta", async (t) => {
    const dir = folder(t);
    const { notices } = await ask(dir, texts().createRepo, { fails: true });
    assert.deepEqual(notices, [texts().failure(texts().repoFailed)]);
    const printed = await ask(dir, texts().createRepo, { mode: "print" });
    assert.deepEqual([printed.questions, printed.notices], [[], [texts().noGit]]);
});

test("no lo ofrece en la carpeta personal o por encima, ni donde ya hay uno", (t) => {
    const dir = folder(t);
    const personal = join(dir, "home", "ana");
    const project = join(personal, "web", "src");
    mkdirSync(project, { recursive: true });
    assert.equal(canBeCreated(project, personal), true);
    for (const not of [personal, join(dir, "home"), parse(dir).root]) {
        assert.equal(canBeCreated(not, personal), false);
    }
    // Uno que git no pudo leer, también en una carpeta de más arriba.
    writeFileSync(join(personal, "web", ".git"), "gitdir: /no/existe");
    assert.equal(canBeCreated(project, personal), false);
});
