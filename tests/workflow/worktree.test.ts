import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { writeText } from "../../src/extensions/workflow/documents.ts";
import {
    createWorktree,
    listAllWorks,
    readRepository,
    rootOf,
    taken,
    worktreePath,
} from "../../src/extensions/workflow/worktree.ts";
import { sameFolderIn } from "../../src/shared/worktrees.ts";
import { createRepository, execute } from "../shared/repository.ts";

const document = (title: string) => `# ${title}\n\n## Tasks\n\n- [ ] one\n`;

test("a repository without commits has nothing to branch from", async (t) => {
    const { folder } = createRepository(t);
    const repository = (await readRepository(execute, folder))!;
    assert.equal(repository.hasCommits, false);
});

test("a worktree goes inside the project, out of git's sight, on its own branch and without what is uncommitted", async (t) => {
    const { folder, git } = createRepository(t);
    mkdirSync(join(folder, "sub"));
    writeFileSync(join(folder, "sub", "a.txt"), "a\n");
    git("add", ".");
    git("commit", "-qm", "x");
    writeFileSync(join(folder, "new.txt"), "n\n");

    const repository = (await readRepository(execute, join(folder, "sub")))!;
    assert.equal(repository.root, folder);
    assert.equal(await rootOf(execute, join(folder, "sub")), folder);
    assert.equal(worktreePath(repository, "csv"), join(folder, ".qode", "worktrees", "csv"));
    assert.equal(await taken(execute, repository, "csv"), undefined);

    const created = await createWorktree(execute, repository, "csv");
    assert.equal(created, realpathSync(worktreePath(repository, "csv")));
    // Only the new file of the project: not the worktree, which git would take as one inside it.
    assert.equal(String(git("status", "--porcelain")), "?? new.txt\n");
    assert.match((await taken(execute, repository, "csv"))!, /branch feat\/csv already exists/);
    assert.equal(sameFolderIn(folder, join(folder, "sub"), created), join(created, "sub"));
    assert.equal(sameFolderIn(folder, folder, created), created);

    // From the worktree, the main copy is still the project's.
    const inside = (await readRepository(execute, created))!;
    assert.equal(inside.branch, "feat/csv");
    assert.equal(inside.main, folder);
    assert.equal(worktreePath(inside, "other"), join(dirname(created), "other"));
    assert.ok(!existsSync(join(created, "new.txt")));
    // Excluded once, however many there are.
    await createWorktree(execute, inside, "other");
    const excluded = readFileSync(join(folder, ".git", "info", "exclude"), "utf8");
    assert.equal(excluded.split("\n").filter((line) => line === "/.qode/worktrees/").length, 1);
});

test("each document is listed once, from the copy of its branch", async (t) => {
    const { folder, git } = createRepository(t);
    writeText(folder, "csv", document("old"));
    git("add", ".");
    git("commit", "-qm", "x");
    const created = await createWorktree(execute, (await readRepository(execute, folder))!, "csv");
    writeText(created, "csv", document("new"));
    writeText(folder, "local", document("local"));

    const works = listAllWorks(await readRepository(execute, folder), folder);
    assert.deepEqual(works.map(({ name, title, root }) => [name, title, root]).sort(), [
        ["csv", "new", created],
        ["local", "local", folder],
    ]);
    // Without git, those of the folder.
    assert.deepEqual(listAllWorks(undefined, folder).map(({ name }) => name).sort(), ["csv", "local"]);
});
