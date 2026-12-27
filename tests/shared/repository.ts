import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type { Run } from "../../src/shared/git.ts";

// Like `pi.exec`: without standard input.
export const execute: Run = (command, args, { cwd }) =>
    new Promise((resolveIt) => {
        const proc = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "ignore"] });
        let stdout = "";
        proc.stdout.on("data", (data) => (stdout += data));
        proc.on("close", (code) => resolveIt({ code: code ?? 1, stdout }));
    });

// An empty repository in a temporary folder, without the user's configuration.
export function createRepository(t: TestContext) {
    // The native one also gives the long name Windows has for "RUNNER~1", which is what git says.
    const folder = realpathSync.native(mkdtempSync(join(tmpdir(), "qode-git-")));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const git = (...args: string[]) =>
        execFileSync("git", ["-c", "user.name=p", "-c", "user.email=p@p", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], {
            cwd: folder,
            stdio: ["ignore", "pipe", "ignore"],
        });
    git("init", "-q");
    return { folder, git };
}
