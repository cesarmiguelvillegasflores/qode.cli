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
import { repositoryTexts } from "../../src/shared/offerRepository.ts";
import { canBeCreated } from "../../src/shared/repository.ts";
import { texts } from "../../src/extensions/changes/texts.ts";

function folder(t: TestContext) {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

// Asks for the changes in a folder and answers the offer.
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
                // Without input, like pi's: `hash-object --stdin` waits for it.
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
            input: async () => "ana@example.com",
        },
    });
    return { notices, questions, emitted };
}

test("creates the repository only if chosen", async (t) => {
    const dir = folder(t);
    for (const reply of [undefined, repositoryTexts().notNow]) {
        const { questions } = await ask(dir, reply);
        assert.equal(questions.length, 1);
        assert.equal(existsSync(join(dir, ".git")), false);
    }
    const { notices, emitted } = await ask(dir, repositoryTexts().create);
    assert.deepEqual(emitted, [[REPOSITORY_EVENT, dir]]);
    assert.equal(existsSync(join(dir, ".git")), true);
    assert.deepEqual(notices, [repositoryTexts().created, texts().noChanges]);
    // No longer offered.
    assert.deepEqual((await ask(dir, undefined)).questions, []);
});

test("if git fails it says so, and outside the interface it does not ask", async (t) => {
    const dir = folder(t);
    const { notices } = await ask(dir, repositoryTexts().create, { fails: true });
    assert.deepEqual(notices, [texts().failure(repositoryTexts().failed)]);
    const printed = await ask(dir, repositoryTexts().create, { mode: "print" });
    assert.deepEqual([printed.questions, printed.notices], [[], [texts().noGit]]);
});

test("does not offer it in the home folder or above, nor where there is one already", (t) => {
    const dir = folder(t);
    const personal = join(dir, "home", "ana");
    const project = join(personal, "web", "src");
    mkdirSync(project, { recursive: true });
    assert.equal(canBeCreated(project, personal), true);
    for (const not of [personal, join(dir, "home"), parse(dir).root]) {
        assert.equal(canBeCreated(not, personal), false);
    }
    // One git could not read, also in a folder further up.
    writeFileSync(join(personal, "web", ".git"), "gitdir: /does/not-exist");
    assert.equal(canBeCreated(project, personal), false);
});
