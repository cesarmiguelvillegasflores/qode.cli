import { diffTrees, readTrees } from "./changes.ts";
import type { Changes, File, Tree } from "./changes.ts";
import { git, storeRun } from "./git.ts";
import type { Run } from "./git.ts";
import { forgetMarks, headTree, nameOf, readMarks, snapshot, storeOf, withFiles, writeMarks } from "./snapshot.ts";

// What the user has yet to review, whether it is committed or not. Each branch has two marks:
// - reviewed: the files as the user has seen them; what differs from it is to be reviewed;
// - task: where the list starts, so that what was reviewed stays listed.
// Without them, what is to review is what is uncommitted. A large task sets them when it starts.

const pathsOf = ({ path, before }: File) => (before === undefined ? [path] : [before, path]);

// A branch's marks, that of the worktree unless another is named, and git able to read them.
async function open(run: Run, root: string, named?: string) {
    const store = await storeOf(run, root);
    if (!store) {
        return undefined;
    }
    const branch = named ?? (await nameOf(run, root));
    return { store, branch, marks: await readMarks(store, branch), git: storeRun(store) };
}

async function sectionsOf(run: Run, tree: Tree): Promise<{ pending: Tree; reviewed: Tree }> {
    const { root } = tree.changes;
    const plain = {
        pending: { ...tree, section: "pending" as const },
        reviewed: { ...tree, section: "reviewed" as const, changes: { ...tree.changes, files: [] } },
    };
    const review = await open(run, root);
    const mark = review?.marks.reviewed ?? review?.marks.task;
    if (!review || !mark) {
        return plain;
    }
    const { store, marks } = review;
    const from = marks.task ?? (await headTree(run, store, root));
    const to = await snapshot(run, store, root);
    if (!from || !to) {
        return plain;
    }
    const [pending, since] = await Promise.all([diffTrees(review.git, root, mark, to), diffTrees(review.git, root, from, to)]);
    if (!pending || !since) {
        return plain;
    }
    const unseen = new Set(pending.flatMap(pathsOf));
    const rest = since.filter((file) => !pathsOf(file).some((path) => unseen.has(path)));
    return {
        pending: { ...plain.pending, changes: { root, base: mark, to, store, files: pending } },
        reviewed: { ...plain.reviewed, changes: { root, base: from, to, store, files: rest } },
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

/** Those of a worktree's branch still to be reviewed, if it has marks. */
export async function pendingFiles(run: Run, root: string): Promise<File[]> {
    const review = await open(run, root);
    const mark = review?.marks.reviewed ?? review?.marks.task;
    const now = mark && (await snapshot(run, review!.store, root));
    return now ? ((await diffTrees(review!.git, root, mark!, now)) ?? []) : [];
}

// The marks of the worktree's branch, with a start: so that what gets reviewed does not leave
// the list on being committed.
async function started(run: Run, root: string) {
    const review = await open(run, root);
    if (!review) {
        return undefined;
    }
    const task = review.marks.task ?? review.marks.reviewed ?? (await headTree(run, review.store, root));
    return task ? { ...review, marks: { task, reviewed: review.marks.reviewed ?? task } } : undefined;
}

/** Marks a file as reviewed, as it was shown, or takes it back to what is to be reviewed. */
export async function markFile(run: Run, { root, to }: Changes, file: File, seen: boolean) {
    const review = await started(run, root);
    if (!review) {
        return false;
    }
    const { store, branch, marks } = review;
    const source = seen ? (to ?? (await snapshot(run, store, root))) : marks.task;
    const tree = source && (await withFiles(store, root, marks.reviewed, source, pathsOf(file)));
    return tree ? writeMarks(store, branch, { ...marks, reviewed: tree }) : false;
}

/** Marks as reviewed all that was shown to be reviewed. */
export async function markAll(run: Run, trees: readonly Tree[]) {
    const done = await Promise.all(
        trees
            .filter(({ section }) => section === "pending")
            .map(async ({ changes: { root, to } }) => {
                const review = await started(run, root);
                const tree = review && (to ?? (await snapshot(run, review.store, root)));
                return tree ? writeMarks(review.store, review.branch, { ...review.marks, reviewed: tree }) : false;
            }),
    );
    return done.every(Boolean);
}

/**
 * On starting a large task: what it changes is to be reviewed, committed or not. `fresh` for a
 * branch just created, so that it takes nothing from a deleted one of the same name.
 */
export async function startReview(run: Run, root: string, fresh = false) {
    const review = await open(run, root);
    if (!review) {
        return;
    }
    const { store, branch } = review;
    const marks = fresh ? {} : review.marks;
    const [head, now] = await Promise.all([headTree(run, store, root), snapshot(run, store, root)]);
    if (!head || !now) {
        return;
    }
    const mark = marks.reviewed ?? marks.task;
    // With something of before still to review, the list keeps starting where it did.
    if (mark && (await diffTrees(review.git, root, mark, now))?.length) {
        await writeMarks(store, branch, { task: marks.task ?? mark, reviewed: mark });
        return;
    }
    await writeMarks(store, branch, { task: head, reviewed: marks.reviewed ?? head });
}

/** For a branch that is deleted. */
export async function forgetReview(run: Run, root: string, branch: string) {
    const store = await storeOf(run, root);
    if (store) {
        await forgetMarks(store, branch);
    }
}

/**
 * After merging the branch of the worktree `from` into `target`: what was reviewed there is not
 * to be reviewed again, and what was not seen is in the list of `target` too.
 */
export async function carryReview(run: Run, from: string, target: string) {
    const commit = async (root: string, name: string) => (await git(run, root, ["rev-parse", "--verify", "--quiet", name]))?.trim();
    const [source, review, second, tip] = await Promise.all([
        open(run, from),
        open(run, from, target),
        commit(from, `refs/heads/${target}^2`),
        commit(from, "HEAD"),
    ]);
    // Only right after that merge: git also says it merged when there was nothing left to.
    if (!source?.marks.reviewed || !review || !second || second !== tip) {
        return;
    }
    const unseen = (await pendingFiles(run, from)).flatMap(pathsOf);
    const own = review.marks.reviewed ?? review.marks.task;
    // With nothing left to see and no list there, one is not started.
    if (!own && unseen.length === 0) {
        return;
    }
    const previous = `refs/heads/${target}^1^{tree}`;
    const mark = own ?? (await commit(from, previous));
    if (!mark) {
        return;
    }
    const [merged, before] = await Promise.all([
        diffTrees(review.git, from, previous, `refs/heads/${target}^{tree}`),
        diffTrees(review.git, from, mark, previous),
    ]);
    if (!merged || !before) {
        return;
    }
    const left = new Set([...unseen, ...before.flatMap(pathsOf)]);
    const paths = merged.flatMap(pathsOf).filter((path) => !left.has(path));
    const reviewed = paths.length > 0 ? await withFiles(review.store, from, mark, `refs/heads/${target}`, paths) : mark;
    if (reviewed) {
        await writeMarks(review.store, target, { task: review.marks.task ?? mark, reviewed });
    }
}
