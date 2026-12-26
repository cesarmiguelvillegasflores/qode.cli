import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { REPOSITORY_EVENT } from "../../src/shared/git.ts";
import { lendTerminal } from "../../src/shared/terminal.ts";
import { lazygit } from "../../src/extensions/lazygit/index.ts";
import { commandFor } from "../../src/extensions/lazygit/install.ts";
import { texts } from "../../src/extensions/lazygit/texts.ts";

const linux = (osRelease?: string) => commandFor({ platform: "linux", osRelease });

test("the command to install it is each system's", () => {
    assert.equal(linux("NAME=Arch\nID=arch\n"), "sudo pacman -S lazygit");
    assert.equal(linux('ID="cachyos"\nID_LIKE="arch"\n'), "sudo pacman -S lazygit");
    assert.equal(linux("ID=fedora\nVARIANT_ID=workstation"), "sudo dnf install lazygit");
    // They do not have it, or have an old one.
    for (const another of [undefined, "", "ID=ubuntu\nID_LIKE=debian", 'ID="rocky"\nID_LIKE="rhel fedora"']) {
        assert.match(linux(another), /^curl .*install\.sh \| sh$/);
    }
    assert.match(commandFor({ platform: "win32" }), /^winget/);
    assert.match(commandFor({ platform: "darwin", homebrew: true }), /^brew/);
    assert.match(commandFor({ platform: "darwin" }), /^curl/);
});

function prepare({ installed = true, repo = true, still = true, reply = undefined as string | undefined } = {}) {
    let handler: any;
    const done: string[] = [];
    const questions: string[] = [];
    const notices: string[] = [];
    // Puts in the PATH a lazygit that does nothing.
    const dir = mkdtempSync(join(tmpdir(), "qode-"));
    writeFileSync(join(dir, "lazygit"), '#!/bin/sh\n: > "$0.opened"\n');
    chmodSync(join(dir, "lazygit"), 0o755);
    const tui = {
        stop: () => done.push("stop"),
        start: () => done.push("follow"),
        requestRender() {},
    };
    lazygit({
        on() {},
        events: { on() {}, emit: (event: string) => done.push(event) },
        registerCommand: (_n: string, options: any) => (handler = options.handler),
        exec: async (command: string) => ({ code: (command === "git" ? repo : installed) ? 0 : 1, stdout: "" }),
    } as unknown as ExtensionAPI);
    const open = async () => {
        const before = process.env["PATH"];
        process.env["PATH"] = `${dir}:${before}`;
        try {
            await handler("", {
                cwd: dir,
                mode: "tui",
                isIdle: () => still,
                ui: {
                    notify: (text: string) => notices.push(text),
                    select: async (title: string) => (questions.push(title), reply),
                    custom: (f: Function) => void f(tui, {}, {}, () => {}),
                },
            });
            return existsSync(join(dir, "lazygit.opened"));
        } finally {
            process.env["PATH"] = before;
            rmSync(dir, { recursive: true, force: true });
        }
    };
    return { open, done, questions, notices };
}

test("hands it the terminal and on returning git is read again", { skip: process.platform === "win32" }, async () => {
    const p = prepare();
    assert.equal(await p.open(), true);
    assert.deepEqual(p.done, ["stop", "follow", REPOSITORY_EVENT]);
    assert.deepEqual([p.questions, p.notices], [[], []]);
});

test("without lazygit shows how to install it, and without a repository says so", async () => {
    const without = prepare({ installed: false });
    assert.equal(await without.open(), false);
    assert.ok(without.questions[0]!.includes("lazygit isn't installed"));
    assert.deepEqual(without.done, []);
    const outside = prepare({ repo: false });
    assert.equal(await outside.open(), false);
    assert.match(outside.notices[0]!, /git repository/);
});

test("with the agent working it asks first", { skip: process.platform === "win32" }, async () => {
    assert.equal(await prepare({ still: false }).open(), false);
    assert.equal(await prepare({ still: false, reply: texts().working.yes }).open(), true);
});

test("if the program fails, the terminal is qode's again", async () => {
    const done: string[] = [];
    const tui: any = { stop: () => done.push("stop"), start: () => done.push("follow"), requestRender() {} };
    // On Windows its console opens it, which only says it failed.
    assert.match((await lendTerminal(tui, { program: "qode-missing", args: [], folder: tmpdir() }))!, /ENOENT|^1$/);
    assert.deepEqual(done, ["stop", "follow"]);
});
