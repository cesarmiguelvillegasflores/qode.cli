import { readTrees } from "../../shared/changes.ts";
import type { Tree } from "../../shared/changes.ts";
import type { Run } from "../../shared/git.ts";
import { REVIEWED_MARK, TASK_MARK, readMark, saveMark } from "../../shared/snapshot.ts";

// What the view compares the files with: the last commit, what they were when the user marked
// them as reviewed, or what they were when the large task started. Committing changes none of
// the last two, so the agent's commits do not empty them.

export type Comparison = "uncommitted" | "reviewed" | "task";

export function readCompared(run: Run, folder: string, comparison: Comparison) {
    if (comparison === "uncommitted") {
        return readTrees(run, folder);
    }
    return readTrees(run, folder, async (root) => {
        const task = await readMark(run, root, TASK_MARK);
        if (comparison === "task") {
            // Without one, that worktree had no large task.
            return task ?? null;
        }
        // Before the first review, everything since the task began is new to the user.
        return (await readMark(run, root, REVIEWED_MARK)) ?? task;
    });
}

/** Those that make sense for these worktrees. */
export async function comparisonsOf(run: Run, trees: readonly Tree[]): Promise<Comparison[]> {
    const tasks = await Promise.all(trees.map(({ changes }) => readMark(run, changes.root, TASK_MARK)));
    return ["uncommitted", "reviewed", ...(tasks.some(Boolean) ? ["task" as const] : [])];
}

/** Marks as reviewed what every worktree holds now. */
export async function markReviewed(run: Run, folder: string) {
    const trees = await readTrees(run, folder);
    const done = await Promise.all((trees ?? []).map(({ changes }) => saveMark(run, changes.root, REVIEWED_MARK)));
    return done.length > 0 && done.every(Boolean);
}
