import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { newDocument, readBase } from "../../src/extensions/workflow/document.ts";
import { writeText } from "../../src/extensions/workflow/documents.ts";
import { afterCheck, finishWork } from "../../src/extensions/workflow/finish.ts";
import type { Check } from "../../src/extensions/workflow/verify.ts";
import { startReview } from "../../src/shared/review.ts";
import { defaultTarget, merge } from "../../src/extensions/workflow/integrate.ts";
import { savePresence } from "../../src/extensions/workflow/presence.ts";
import { readRepository } from "../../src/extensions/workflow/worktree.ts";
import { createRepository, execute } from "../shared/repository.ts";

// A project with `main` and `dev`, open on `dev`, and a task done in its worktree on feat/cart.
function prepare(t: TestContext) {
    const { folder, git } = createRepository(t);
    const worktree = `${folder}-worktrees/cart`;
    t.after(() => rmSync(`${folder}-worktrees`, { recursive: true, force: true }));
    const read = (...args: string[]) => String(git(...args)).trim();
    const inWorktree = (...args: string[]) => String(execFileSync("git", args, { cwd: worktree })).trim();

    git("symbolic-ref", "HEAD", "refs/heads/main");
    git("config", "user.name", "Ana");
    git("config", "user.email", "ana@example.com");
    git("config", "commit.gpgsign", "false");
    // Git for Windows would check files out with its line endings.
    git("config", "core.autocrlf", "false");
    writeFileSync(join(folder, ".gitignore"), "odd/\n.env\n");
    writeFileSync(join(folder, "a.txt"), "one\n");
    git("add", ".");
    git("commit", "-qm", "x");
    git("switch", "-q", "-c", "dev");
    git("worktree", "add", "-q", "-b", "feat/cart", worktree, "HEAD");

    const work = { title: "Add a cart", objective: "Buy", base: "dev", branch: "feat/cart", eachTask: false, requirements: ["x"], tasks: [] };
    writeText(worktree, "cart", newDocument(work, "en", "2026-01-02"), { isNew: true });
    writeFileSync(join(worktree, "cart.txt"), "cart\n");
    const merged = async (target = "dev") => merge(execute, (await readRepository(execute, folder))!, "feat/cart", target);
    const commit = () => {
        inWorktree("add", "--all");
        inWorktree("commit", "-qm", "cart");
    };
    return { folder, worktree, git, read, commit, merged };
}

// Runs what is offered at the end of the task, from the main folder, picking by number.
async function finish(folder: string, ...picks: number[]) {
    return finishWith({}, folder, ...picks);
}

async function finishWith(options: { into?: string; verifies?: boolean }, folder: string, ...picks: number[]) {
    const asked: { title: string; choices: string[] }[] = [];
    const notices: string[] = [];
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
    const said: string[] = [];
    const told: string[] = [];
    const checks: Check[] = [];
    const pi = {
        // The changes view, closed at once.
        events: { emit: (_event: string, data?: { done?: () => void }) => data?.done?.() },
        getActiveTools: () => (options.verifies ? ["qode_report_check"] : []),
        sendUserMessage() {},
        sendMessage: (message: { content: string; details: { said?: string } | Check }) => {
            told.push(message.content);
            if ("source" in message.details) checks.push(message.details as never);
            if ("said" in message.details && message.details.said) said.push(message.details.said);
        },
    };
    await finishWork({ pi: pi as never, run: execute, ctx: ctx as never, again: () => {}, ...options }, "cart");
    return { asked, notices, said, told, checks, ctx, pi };
}

test("dev comes first as the target, then the branch it started from", () => {
    assert.equal(defaultTarget(["main", "dev", "x"], "x", "feat/a"), "dev");
    assert.equal(defaultTarget(["main", "x"], "x", "feat/a"), "x");
    assert.equal(defaultTarget(["main"], undefined, "feat/a"), "main");
    assert.equal(defaultTarget(["feat/a"], undefined, "feat/a"), undefined);
});

test("the document says the branch it started from", () => {
    const work = { title: "T", objective: "o", base: "dev", branch: "feat/t", eachTask: false, requirements: ["x"], tasks: ["y"] };
    assert.equal(readBase(newDocument(work, "es", "2026-01-02")), "dev");
    assert.equal(readBase(newDocument({ ...work, base: undefined }, "en", "2026-01-02")), undefined);
});

test("it is merged where the target is open, with a merge commit", async (t) => {
    const { folder, read, commit, merged } = prepare(t);
    commit();
    assert.deepEqual(await merged(), { kind: "merged" });
    assert.equal(readFileSync(join(folder, "cart.txt"), "utf8"), "cart\n");
    assert.equal(read("log", "-1", "--format=%s"), "Merge branch 'feat/cart' into dev");
});

test("a target that nothing has open is merged without moving any folder", async (t) => {
    const { folder, read, commit, merged } = prepare(t);
    commit();
    assert.deepEqual(await merged("main"), { kind: "merged" });
    assert.equal(read("branch", "--show-current"), "dev");
    assert.equal(read("show", "main:cart.txt"), "cart");
    assert.equal((await readRepository(execute, folder))!.copies.length, 2);
});

test("not over uncommitted changes of the target", async (t) => {
    const { folder, commit, merged } = prepare(t);
    commit();
    writeFileSync(join(folder, "a.txt"), "mine\n");
    assert.deepEqual(await merged(), { kind: "dirty", folder, files: ["a.txt"] });
    assert.equal(existsSync(join(folder, "cart.txt")), false);
});

test("a conflict is taken back", async (t) => {
    const { folder, worktree, git, read, commit, merged } = prepare(t);
    writeFileSync(join(worktree, "a.txt"), "theirs\n");
    commit();
    writeFileSync(join(folder, "a.txt"), "ours\n");
    git("commit", "-qam", "ours");

    assert.deepEqual(await merged(), { kind: "conflict" });
    assert.equal(read("status", "--porcelain", "--untracked-files=no"), "");
    assert.equal(readFileSync(join(folder, "a.txt"), "utf8"), "ours\n");
});

test("leaving it changes nothing", async (t) => {
    const { folder, read } = prepare(t);
    const before = read("rev-parse", "dev");
    const { asked } = await finish(folder, 3);
    assert.deepEqual(asked[0]!.choices, ["Improve something", "Integrate into dev", "Integrate into another branch…", "Leave it as it is"]);
    assert.equal(read("rev-parse", "dev"), before);
});

test("it commits what is left only if told to, integrates, and removes keeping the document", async (t) => {
    const { folder, worktree, read } = prepare(t);
    writeFileSync(join(worktree, ".env"), "KEY=1\n");
    const before = read("rev-parse", "dev");
    // Integrate, and cancel at the uncommitted changes.
    const cancelled = await finish(folder, 1, 1);
    assert.match(cancelled.asked[1]!.title, /uncommitted changes:\n  cart\.txt/);
    assert.equal(read("rev-parse", "dev"), before);

    const { asked, notices } = await finish(folder, 1, 0, 0);
    assert.match(asked[2]!.title, /Delete the worktree and the branch feat\/cart\?[\s\S]*\.env/);
    assert.deepEqual(notices, ["Integrated into dev. Nothing was pushed.", "Worktree and branch deleted."]);
    assert.equal(existsSync(worktree), false);
    assert.equal(read("branch", "--list", "feat/cart"), "");
    assert.match(readFileSync(join(folder, "odd", "tasks", "cart.md"), "utf8"), /# Add a cart/);
});

test("keeping them leaves the worktree and the branch", async (t) => {
    const { folder, worktree, read, commit } = prepare(t);
    commit();
    await finish(folder, 1, 1);
    assert.equal(existsSync(worktree), true);
    assert.equal(read("show", "dev:cart.txt"), "cart");
});

test("a worktree with another qode open in it is not deleted", async (t) => {
    const { folder, worktree, read, commit } = prepare(t);
    commit();
    const agentDir = mkdtempSync(join(tmpdir(), "qode-agent-"));
    const previous = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = agentDir;
    t.after(() => {
        if (previous === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = previous;
        rmSync(agentDir, { recursive: true, force: true });
    });
    // The test runner: another process that is running.
    savePresence({ pid: process.ppid, root: realpathSync(worktree) });

    const { notices, told } = await finish(folder, 1);
    assert.match(notices[1]!, /Another session is open in the worktree of feat\/cart/);
    assert.match(told[0]!, /another session is open in it/);
    assert.equal(existsSync(worktree), true);
    assert.equal(read("show", "dev:cart.txt"), "cart");
});

test("from the worktree, the conversation moves out before it is deleted, and says so", async (t) => {
    const { folder, worktree, commit } = prepare(t);
    commit();
    const sessions = realpathSync(mkdtempSync(join(tmpdir(), "qode-sessions-")));
    t.after(() => rmSync(sessions, { recursive: true, force: true }));
    const sent: { content: string; details: object }[] = [];
    let switched: string | undefined;
    const ctx = {
        cwd: worktree,
        // A conversation without messages: pi has given it a name but not written it.
        sessionManager: { getSessionFile: () => join(sessions, "none.jsonl"), getSessionDir: () => sessions },
        ui: { notify: () => {}, select: async (_title: string, choices: string[]) => choices[choices.length === 4 ? 1 : 0] },
        switchSession: async (path: string, { withSession }: { withSession: (next: unknown) => Promise<void> }) => {
            switched = path;
            await withSession({ sendMessage: async (message: (typeof sent)[number]) => void sent.push(message) });
        },
    };
    const pi = { events: { emit() {} }, getActiveTools: () => [], sendUserMessage() {} };
    await finishWork({ pi: pi as never, run: execute, ctx: ctx as never, again: () => {} }, "cart");

    assert.equal(JSON.parse(readFileSync(switched!, "utf8")).cwd, folder);
    assert.equal(existsSync(worktree), false);
    assert.deepEqual(sent[0]!.details, { target: "dev", removed: true, folder, branch: "dev" });
    assert.match(sent[0]!.content, /integrated into dev and its worktree deleted/);
});

test("with files not reviewed yet, it says so before deleting and offers to review them", async (t) => {
    const { folder, worktree, commit } = prepare(t);
    await startReview(execute, worktree);
    writeFileSync(join(worktree, "cart.txt"), "cart and total\n");
    commit();
    // Integrate into dev, then "Review them first", and close the question.
    const { asked } = await finish(folder, 1, 0);
    assert.match(asked[1]!.title, /1 file you haven't reviewed yet\. They stay in the list of dev/);
    assert.deepEqual(asked[1]!.choices, ["Review them first", "Delete them", "Keep them"]);
    // It comes back after the changes.
    assert.deepEqual(asked[2]!.choices, ["Review them first", "I've reviewed them: delete", "Keep them"]);
    assert.ok(existsSync(worktree));
});

// The case that stopped a merge: the files of the task were still loose in the project.
test("files not in git that the branch brings are replaced only if told to", async (t) => {
    const { folder, read, commit, merged } = prepare(t);
    commit();
    writeFileSync(join(folder, "cart.txt"), "cart\n");
    assert.deepEqual(await merged(), { kind: "untracked", folder, same: ["cart.txt"], different: [] });

    const { asked, said, told } = await finish(folder, 1, 1);
    assert.match(asked[1]!.title, /are the same as those coming into dev:\n  cart\.txt/);
    assert.match(said[0]!, /Not integrated into dev[^]*cart\.txt/);
    assert.match(told[0]!, /could not integrate feat\/cart into dev[^]*cart\.txt[^]*Do not delete/);
    assert.equal(read("log", "-1", "--format=%s"), "x");

    await finish(folder, 1, 0, 1);
    assert.equal(read("show", "dev:cart.txt"), "cart");
    assert.equal(read("status", "--porcelain", "--untracked-files=no"), "");
});

test("one with other content is not touched", async (t) => {
    const { folder, read, commit } = prepare(t);
    commit();
    writeFileSync(join(folder, "cart.txt"), "mine\n");

    const { asked, said } = await finish(folder, 1);
    assert.equal(asked.length, 1);
    assert.match(said[0]!, /cart\.txt/);
    assert.equal(readFileSync(join(folder, "cart.txt"), "utf8"), "mine\n");
    assert.equal(read("log", "-1", "--format=%s"), "x");
});

test("the replaced files come back if the merge does not finish", async (t) => {
    const { folder, worktree, git, commit, merged } = prepare(t);
    writeFileSync(join(worktree, "a.txt"), "theirs\n");
    commit();
    writeFileSync(join(folder, "a.txt"), "ours\n");
    git("commit", "-qam", "ours");
    writeFileSync(join(folder, "cart.txt"), "cart\n");

    assert.deepEqual(await merge(execute, (await readRepository(execute, folder))!, "feat/cart", "dev", true), { kind: "conflict" });
    assert.equal(readFileSync(join(folder, "cart.txt"), "utf8"), "cart\n");
    assert.ok(await merged());
});

test("integrating a task straight into main says that it skips dev", async (t) => {
    const { folder, read, commit } = prepare(t);
    commit();
    const before = read("rev-parse", "main");

    const { asked } = await finishWith({ into: "main" }, folder, 1, 1);
    assert.equal(asked[0]!.choices[1], "Integrate into main");
    assert.deepEqual(asked[1]!.choices, ["Integrate into it anyway", "Cancel"]);
    assert.equal(read("rev-parse", "main"), before);

    await finishWith({ into: "main" }, folder, 1, 0, 1);
    assert.equal(read("show", "main:cart.txt"), "cart");
});

// Integrates into dev, open in the main folder, where the agent is then asked to check it.
async function integrated(t: TestContext) {
    const made = prepare(t);
    made.commit();
    const before = made.read("rev-parse", "dev");
    const first = await finishWith({ verifies: true }, made.folder, 1);
    return { ...made, before, first, check: first.checks[0]! };
}

const after = (first: Awaited<ReturnType<typeof finishWith>>, check: Check, passed: boolean) =>
    afterCheck({ pi: first.pi as never, run: execute, ctx: first.ctx as never }, { check, passed, summary: "1 test fails" });

test("after integrating, the agent is asked to check before anything is deleted", async (t) => {
    const { worktree, before, read, first, check } = await integrated(t);
    assert.equal(first.asked.length, 1);
    assert.match(first.told[0]!, /Check that everything still works/);
    assert.deepEqual([check.source, check.target, check.before, check.merge], ["feat/cart", "dev", before, read("rev-parse", "dev")]);
    assert.equal(existsSync(worktree), true);
});

test("once the checks pass, it offers to delete the worktree", async (t) => {
    const { folder, worktree, read, commit } = prepare(t);
    commit();
    const first = await finishWith({ verifies: true }, folder, 1);
    first.ctx.ui.select = async (title: string, choices: string[]) => {
        assert.match(title, /Delete the worktree/);
        return choices.at(-2);
    };
    assert.equal(await after(first, first.checks[0]!, true), true);
    assert.equal(existsSync(worktree), false);
    assert.equal(read("show", "dev:cart.txt"), "cart");
});

test("if they fail, the integration can be undone, and the worktree stays", async (t) => {
    const { worktree, before, read, first, check } = await integrated(t);
    first.ctx.ui.select = async (title: string, choices: string[]) => {
        assert.match(title, /checks fail on dev[\s\S]*1 test fails/);
        return choices[1];
    };
    assert.equal(await after(first, check, false), false);
    assert.equal(read("rev-parse", "dev"), before);
    assert.equal(existsSync(worktree), true);
    assert.match(first.said.at(-1)!, /Integration undone/);
});

test("it is not undone over later commits", async (t) => {
    const { git, read, first, check } = await integrated(t);
    git("commit", "-qm", "later", "--allow-empty");
    const head = read("rev-parse", "dev");
    first.ctx.ui.select = async (_title: string, choices: string[]) => choices[1];
    await after(first, check, false);
    assert.equal(read("rev-parse", "dev"), head);
    assert.match(first.said.at(-1)!, /couldn't be undone safely/);
});

test("fixing it asks the agent to do it on the target", async (t) => {
    const { first, check } = await integrated(t);
    first.ctx.ui.select = async (_title: string, choices: string[]) => choices[0];
    await after(first, check, false);
    assert.match(first.told.at(-1)!, /fixed here, on dev: 1 test fails/);
});

test("after reviewing the changes, the question about the worktree comes back", async (t) => {
    const { folder, worktree, commit } = prepare(t);
    await startReview(execute, worktree);
    commit();
    const first = await finishWith({ verifies: true }, folder, 1);
    const asked: string[][] = [];
    let opened = 0;
    first.ctx.ui.select = async (_title: string, choices: string[]) => {
        asked.push(choices);
        // Review, and then delete.
        return choices[asked.length === 1 ? 0 : choices.length - 2];
    };
    first.pi.events.emit = ((_event: string, data?: { done?: () => void }) => {
        if (data?.done) {
            opened++;
            data.done();
        }
    }) as never;
    await after(first, first.checks[0]!, true);
    assert.equal(opened, 1);
    assert.deepEqual(asked[0], ["Review them first", "Delete them", "Keep them"]);
    assert.deepEqual(asked[1], ["Review them first", "I've reviewed them: delete", "Keep them"]);
    assert.equal(existsSync(worktree), false);
});

test("what was not reviewed is still counted when the target is open nowhere", async (t) => {
    const { folder, worktree, git, commit } = prepare(t);
    await startReview(execute, worktree);
    writeFileSync(join(worktree, "cart.txt"), "cart and total\n");
    commit();
    git("branch", "-f", "main", "dev");
    // Into main, anyway, review them, and close the question.
    const { asked } = await finishWith({ into: "main" }, folder, 1, 0, 0);
    assert.match(asked.at(-1)!.title, /1 file you haven't reviewed yet/);
    assert.equal(asked.at(-1)!.choices.length, 3);
});
