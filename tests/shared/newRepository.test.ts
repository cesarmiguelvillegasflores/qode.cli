import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { canBeCreated, createRepository } from "../../src/shared/repository.ts";
import { execute } from "./repository.ts";

// Without the user's configuration: whether git knows who commits is up to each test.
const settings = mkdtempSync(join(tmpdir(), "qode-config-"));
process.env["GIT_CONFIG_GLOBAL"] = join(settings, "gitconfig");
process.env["GIT_CONFIG_NOSYSTEM"] = "1";
for (const name of ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "EMAIL"]) {
    delete process.env[name];
}
process.on("exit", () => rmSync(settings, { recursive: true, force: true }));

function prepare(t: TestContext, files: Record<string, string> = {}) {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), "qode-new-")));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(join(folder, path, ".."), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    const git = (...args: string[]) => String(execFileSync("git", args, { cwd: folder, stdio: ["ignore", "pipe", "ignore"] })).trim();
    const asked: string[] = [];
    const ask = async (what: string) => {
        asked.push(what);
        return what === "name" ? "Ana" : "ana@example.com";
    };
    return { folder, git, asked, ask };
}

test("main and dev, with the files and without the secrets, and the identity only here", async (t) => {
    const { folder, git, asked, ask } = prepare(t, {
        "index.html": "hi\n",
        ".env": "KEY=1\n",
        ".env.example": "KEY=\n",
        "web/node_modules/x/index.js": "x\n",
    });
    assert.equal(await createRepository(execute, folder, ask), true);

    assert.deepEqual(asked, ["name", "email"]);
    assert.equal(git("config", "--local", "user.email"), "ana@example.com");
    assert.equal(existsSync(process.env["GIT_CONFIG_GLOBAL"]!), false);
    assert.equal(git("branch", "--show-current"), "dev");
    assert.equal(git("rev-parse", "main"), git("rev-parse", "dev"));
    assert.deepEqual(git("ls-files").split("\n"), [".env.example", ".gitignore", "index.html"]);
    assert.equal(git("status", "--porcelain"), "");
});

test("a .gitignore of the user's is not touched, and the secrets stay out", async (t) => {
    const { folder, git, ask } = prepare(t, { ".gitignore": "*.log\n", ".env": "KEY=1\n", "a.log": "a\n", "a.txt": "a\n" });
    await createRepository(execute, folder, ask);

    assert.equal(readFileSync(join(folder, ".gitignore"), "utf8"), "*.log\n");
    assert.deepEqual(git("ls-files").split("\n"), [".gitignore", "a.txt"]);
});

test("an empty folder gets its two branches too", async (t) => {
    const { folder, git, ask } = prepare(t);
    await createRepository(execute, folder, ask);

    assert.deepEqual(git("branch", "--format=%(refname:short)").split("\n"), ["dev", "main"]);
});

test("without an identity nothing is left behind", async (t) => {
    const { folder } = prepare(t, { "a.txt": "a\n" });
    assert.equal(await createRepository(execute, folder, async () => undefined), false);

    assert.equal(existsSync(join(folder, ".git")), false);
    assert.equal(existsSync(join(folder, ".gitignore")), false);
});

test("not in a folder of projects", (t) => {
    const { folder } = prepare(t, { "one/.git/HEAD": "ref: refs/heads/main\n" });
    assert.equal(canBeCreated(folder, join(settings, "home")), false);
});
