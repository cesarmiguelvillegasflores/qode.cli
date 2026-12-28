import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { integrateWorkTool } from "../../src/extensions/workflow/integrateTool.ts";
import type { Integration } from "../../src/extensions/workflow/integrateTool.ts";
import { releaseWork } from "../../src/extensions/workflow/release.ts";
import { writeText } from "../../src/extensions/workflow/documents.ts";
import { createWorktree, readRepository } from "../../src/extensions/workflow/worktree.ts";
import { createRepository, execute } from "../shared/repository.ts";

// A project open on `dev`, one commit ahead of `main`.
function prepare(t: TestContext) {
    const { folder, git } = createRepository(t);
    const read = (...args: string[]) => String(git(...args)).trim();
    git("symbolic-ref", "HEAD", "refs/heads/main");
    git("config", "user.name", "Ana");
    git("config", "user.email", "ana@example.com");
    git("config", "commit.gpgsign", "false");
    const save = (file: string, message: string) => {
        writeFileSync(join(folder, file), `${file}\n`);
        git("add", file);
        git("commit", "-qm", message);
    };
    save("a.txt", "first");
    git("switch", "-q", "-c", "dev");
    save("cart.txt", "Add the cart");
    return { folder, git, read, save };
}

// Passes to production picking each answer by number.
async function release(folder: string, ...picks: number[]) {
    const asked: { title: string; choices: string[] }[] = [];
    const notices: string[] = [];
    const told: string[] = [];
    const ctx = {
        cwd: folder,
        ui: {
            notify: (text: string) => notices.push(text),
            select: async (title: string, choices: string[]) => {
                asked.push({ title, choices });
                return choices[picks[asked.length - 1] ?? -1];
            },
            input: async () => undefined,
        },
    };
    const pi = { events: { emit() {} }, sendMessage: (message: { content: string }) => told.push(message.content) };
    await releaseWork({ pi: pi as never, run: execute, ctx: ctx as never });
    return { asked, notices, told };
}

test("dev passes to main only once the user says so, without moving the folder", async (t) => {
    const { folder, read, git } = prepare(t);
    writeFileSync(join(folder, "loose.txt"), "x\n");
    const before = read("rev-parse", "main");

    const cancelled = await release(folder, 1);
    assert.match(cancelled.asked[0]!.title, /Pass dev to main\?[^]*Add the cart[^]*1 uncommitted file does not go/);
    assert.equal(read("rev-parse", "main"), before);

    const { told } = await release(folder, 0);
    assert.equal(read("show", "main:cart.txt"), "cart.txt");
    assert.equal(read("branch", "--show-current"), "dev");
    assert.match(told[0]!, /integrated dev into main \(1 commits\)\. Nothing was pushed/);
    assert.equal(String(git("worktree", "list")).trim().split("\n").length, 1);

    assert.deepEqual((await release(folder)).notices, ["main already has everything of dev."]);
});

test("what went straight to main is brought to dev first, and nothing passes yet", async (t) => {
    const { folder, read, git, save } = prepare(t);
    git("switch", "-q", "main");
    save("fix.txt", "Urgent fix");
    git("switch", "-q", "dev");
    const before = read("rev-parse", "main");

    const { asked, notices } = await release(folder, 0);
    assert.match(asked[0]!.title, /main has 1 commit that dev does not[^]*Urgent fix/);
    assert.equal(read("show", "dev:fix.txt"), "fix.txt");
    assert.equal(read("rev-parse", "main"), before);
    assert.match(notices[0]!, /Try it there/);
});

test("the tool only asks qode for what has a worktree and a branch", async (t) => {
    const { folder } = prepare(t);
    const asked: Integration[] = [];
    const tool = integrateWorkTool({ run: execute, integrate: (integration) => void asked.push(integration) }) as any;
    const call = (params: object) => tool.execute("1", params, undefined, undefined, { cwd: folder, hasUI: true });

    await assert.rejects(call({}), /No task has a worktree now/);
    const worktree = await createWorktree(execute, (await readRepository(execute, folder))!, "csv");
    writeText(worktree, "csv", "# CSV\n\n## Tasks\n\n- [ ] one\n");
    await assert.rejects(call({ tasks: ["cart"] }), /No task with its own worktree is named cart\. There are: csv/);
    await assert.rejects(call({ into: "nothing" }), /There is no branch nothing/);

    assert.equal((await call({})).terminate, true);
    await call({ tasks: ["csv"], into: "main" });
    await call({ release: true });
    assert.deepEqual(asked, [
        { kind: "works", names: ["csv"] },
        { kind: "works", names: ["csv"], into: "main" },
        { kind: "release" },
    ]);
});
