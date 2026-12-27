import { diffTrees, readTrees } from "./changes.ts";
import type { Changes, File, Tree } from "./changes.ts";
import { git } from "./git.ts";
import type { Run } from "./git.ts";
import { REVIEWED_MARK, TASK_MARK, headTree, readMark, saveMark, snapshot, withFiles } from "./snapshot.ts";

// What the user has yet to review, whether it is committed or not. Each worktree has two marks:
// - reviewed: the files as the user has seen them; what differs from it is to be reviewed;
// - task: where the list starts, so that what was reviewed stays listed.
// Without them, what is to review is what is uncommitted. A large task sets them when it starts.

const pathsOf = ({ path, before }: File) => (before === undefined ? [path] : [before, path]);

async function sectionsOf(run: Run, tree: Tree): Promise<{ pending: Tree; reviewed: Tree }> {
    const { root } = tree.changes;
    const plain = {
        pending: { ...tree, section: "pending" as const },
        reviewed: { ...tree, section: "reviewed" as const, changes: { ...tree.changes, files: [] } },
    };
    const [seen, start] = await Promise.all([readMark(run, root, REVIEWED_MARK), readMark(run, root, TASK_MARK)]);
    const mark = seen ?? start;
    if (!mark) {
        return plain;
    }
    const from = start ?? (await headTree(run, root));
    const to = await snapshot(run, root);
    if (!from || !to) {
        return plain;
    }
    const [pending, since] = await Promise.all([diffTrees(run, root, mark, to), diffTrees(run, root, from, to)]);
    if (!pending || !since) {
        return plain;
    }
    const unseen = new Set(pending.flatMap(pathsOf));
    const rest = since.filter((file) => !pathsOf(file).some((path) => unseen.has(path)));
    return {
        pending: { ...plain.pending, changes: { root, base: mark, to, files: pending } },
        reviewed: { ...plain.reviewed, changes: { root, base: from, to, files: rest } },
    };
}

/**
 * Those of every worktree, first what is to be reviewed and then what was. The session's is
 * there even with nothing, to say so.
 */
export async function readReview(run: Run, folder: string): Promise<Tree[] | undefined> {
    const trees = await readTrees(run, folder);
    if (!trees) {
        return undefined;
    }
    const sections = await Promise.all(trees.map((tree) => sectionsOf(run, tree)));
    const pending = sections.map((each) => each.pending).filter(({ changes }) => changes.files.length > 0);
    const reviewed = sections.map((each) => each.reviewed).filter(({ changes }) => changes.files.length > 0);
    return [...(pending.length > 0 ? pending : [sections[0]!.pending]), ...reviewed];
}

/** Those of one worktree still to be reviewed, if it has marks. */
export async function pendingFiles(run: Run, root: string): Promise<File[]> {
    const mark = (await readMark(run, root, REVIEWED_MARK)) ?? (await readMark(run, root, TASK_MARK));
    const now = mark && (await snapshot(run, root));
    return now ? ((await diffTrees(run, root, mark!, now)) ?? []) : [];
}

// So that what gets reviewed does not leave the list on being committed.
async function keepStart(run: Run, root: string) {
    if (!(await readMark(run, root, TASK_MARK))) {
        const from = (await readMark(run, root, REVIEWED_MARK)) ?? (await headTree(run, root));
        if (from) {
            await saveMark(run, root, TASK_MARK, from);
        }
    }
}

/** Marks a file as reviewed, as it was shown, or takes it back to what is to be reviewed. */
export async function markFile(run: Run, { root, to }: Changes, file: File, seen: boolean) {
    await keepStart(run, root);
    const base = (await readMark(run, root, REVIEWED_MARK)) ?? (await readMark(run, root, TASK_MARK));
    const source = seen ? (to ?? (await snapshot(run, root))) : await readMark(run, root, TASK_MARK);
    const tree = base && source && (await withFiles(root, base, source, pathsOf(file)));
    return tree ? saveMark(run, root, REVIEWED_MARK, tree) : false;
}

/** Marks as reviewed all that was shown to be reviewed. */
export async function markAll(run: Run, trees: readonly Tree[]) {
    const done = await Promise.all(
        trees
            .filter(({ section }) => section === "pending")
            .map(async ({ changes: { root, to } }) => {
                await keepStart(run, root);
                const tree = to ?? (await snapshot(run, root));
                return tree ? saveMark(run, root, REVIEWED_MARK, tree) : false;
            }),
    );
    return done.every(Boolean);
}

/** On starting a large task: what it changes is to be reviewed, committed or not. */
export async function startReview(run: Run, root: string) {
    const [head, seen, start, now] = await Promise.all([
        headTree(run, root),
        readMark(run, root, REVIEWED_MARK),
        readMark(run, root, TASK_MARK),
        snapshot(run, root),
    ]);
    if (!head || !now) {
        return;
    }
    const mark = seen ?? start;
    // With something of before still to review, the list keeps starting where it did.
    if (mark && (await diffTrees(run, root, mark, now))?.length) {
        await saveMark(run, root, REVIEWED_MARK, mark);
        if (!start) {
            await saveMark(run, root, TASK_MARK, mark);
        }
        return;
    }
    await saveMark(run, root, TASK_MARK, head);
    if (!seen) {
        await saveMark(run, root, REVIEWED_MARK, head);
    }
}

/**
 * After merging the branch of `from` into the worktree `to`: what was reviewed there is not to
 * be reviewed again here. What either side had not seen stays.
 */
export async function carryReview(run: Run, from: string, to: string) {
    const commit = async (root: string, name: string) => (await git(run, root, ["rev-parse", "--verify", "--quiet", name]))?.trim();
    const [mark, seen, second, tip] = await Promise.all([
        readMark(run, to, REVIEWED_MARK),
        readMark(run, from, REVIEWED_MARK),
        commit(to, "HEAD^2"),
        commit(from, "HEAD"),
    ]);
    // Only right after that merge: git also says it merged when there was nothing left to.
    if (!mark || !seen || !second || second !== tip) {
        return;
    }
    const [merged, before] = await Promise.all([
        diffTrees(run, to, "HEAD^1^{tree}", "HEAD^{tree}"),
        diffTrees(run, to, mark, "HEAD^1^{tree}"),
    ]);
    if (!merged || !before) {
        return;
    }
    const left = new Set([...(await pendingFiles(run, from)), ...before].flatMap(pathsOf));
    const paths = merged.flatMap(pathsOf).filter((path) => !left.has(path));
    const tree = paths.length > 0 && (await withFiles(to, mark, "HEAD", paths));
    if (tree) {
        await saveMark(run, to, REVIEWED_MARK, tree);
    }
}
