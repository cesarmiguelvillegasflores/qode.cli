import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { listProject } from "../../src/extensions/sessions/project.ts";
import { createRepository, execute } from "../shared/repository.ts";

// A project with a committed subfolder and a worktree, and a folder of sessions of its own.
function prepare(t: TestContext) {
    const { folder, git } = createRepository(t);
    const worktree = `${folder}-worktrees/cart`;
    const saved = realpathSync(mkdtempSync(join(tmpdir(), "qode-sessions-")));
    t.after(() => {
        rmSync(`${folder}-worktrees`, { recursive: true, force: true });
        rmSync(saved, { recursive: true, force: true });
    });
    mkdirSync(join(folder, "web"));
    writeFileSync(join(folder, "web", "a.txt"), "a\n");
    git("add", ".");
    git("commit", "-qm", "x");
    git("worktree", "add", "-q", "-b", "feat/cart", worktree, "HEAD");

    // A session as pi writes it, last used at that minute.
    const session = (id: string, cwd: string, minute: number, { into = saved, from = "" } = {}) => {
        const at = new Date(Date.UTC(2026, 0, 1, 0, minute));
        const lines = [
            { type: "session", version: 3, id, timestamp: at.toISOString(), cwd, ...(from && { parentSession: join(into, `${from}.jsonl`) }) },
            {
                type: "message",
                id: `${id}-1`,
                parentId: null,
                timestamp: at.toISOString(),
                message: { role: "user", content: id, timestamp: at.getTime() },
            },
        ];
        mkdirSync(into, { recursive: true });
        writeFileSync(join(into, `${id}.jsonl`), lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
    };
    const list = async (cwd: string) => (await listProject(execute, cwd, saved)).map(({ id, branch }) => [id, branch]);
    return { folder, worktree, git, session, list };
}

test("the sessions of every working copy are the project's, with the branch of the others", async (t) => {
    const { folder, worktree, git, session, list } = prepare(t);
    const main = String(git("branch", "--show-current")).trim();
    session("old", folder, 1);
    session("cart", worktree, 3);
    session("new", folder, 2);
    session("another-project", tmpdir(), 4);

    assert.deepEqual(await list(folder), [["cart", "feat/cart"], ["new", undefined], ["old", undefined]]);
    assert.deepEqual(await list(worktree), [["cart", undefined], ["new", main], ["old", main]]);
});

test("from a subfolder, those of the same subfolder", async (t) => {
    const { folder, worktree, session, list } = prepare(t);
    session("root", worktree, 1);
    session("web", join(worktree, "web"), 2);

    assert.deepEqual(await list(join(folder, "web")), [["web", "feat/cart"]]);
});

test("without git there are only those of the folder", async (t) => {
    const { session, list } = prepare(t);
    const plain = realpathSync(mkdtempSync(join(tmpdir(), "qode-plain-")));
    t.after(() => rmSync(plain, { recursive: true, force: true }));
    session("here", plain, 1);

    assert.deepEqual(await list(plain), [["here", undefined]]);
});

test("those of a deleted worktree stay, unless a copy was already brought out", async (t) => {
    const { folder, session, list } = prepare(t);
    session("here", folder, 1);
    session("old", `${folder}-worktrees/old`, 3);
    session("moved", `${folder}-worktrees/done`, 2);
    session("back", folder, 4, { from: "moved" });
    session("another-project", `${folder}x-worktrees/old`, 5);

    assert.deepEqual(await list(folder), [["back", undefined], ["old", "old"], ["here", undefined]]);
});

test("those of a deleted worktree inside the project are found too", async (t) => {
    const { folder, session, list } = prepare(t);
    session("here", folder, 1);
    session("old", join(folder, ".qode", "worktrees", "old"), 2);

    assert.deepEqual(await list(folder), [["old", "old"], ["here", undefined]]);
});

test("they are found where pi keeps them by default", async (t) => {
    const { folder, session } = prepare(t);
    const agent = realpathSync(mkdtempSync(join(tmpdir(), "qode-agent-")));
    const previous = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = agent;
    t.after(() => {
        if (previous === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = previous;
        rmSync(agent, { recursive: true, force: true });
    });
    const gone = `${folder}-worktrees/old`;
    session("old", gone, 1, { into: SessionManager.create(gone).getSessionDir() });

    const found = await listProject(execute, folder, undefined);
    assert.deepEqual(found.map(({ id, branch, gone }) => [id, branch, gone?.home]), [["old", "old", folder]]);
});
