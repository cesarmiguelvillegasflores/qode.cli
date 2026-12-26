import { setTimeout as wait } from "node:timers/promises";
import type { ProcessInfo } from "../../shared/processes.ts";
import type { System } from "./platforms/types.ts";

// What it is given to close well before killing it.
const DEADLINE = 3000;
const EVERY = 100;
// While stopping a tree, children may be born that were not in the first read.
const PASSES = 3;

type Who = Pick<ProcessInfo, "pid" | "start">;

/**
 * A process with everything it launched, from top to bottom. Empty if it is gone: another may
 * now have its number, but not its start time.
 */
async function readTree({ pid, start }: Who, system: System): Promise<Who[]> {
    const statuses = await system.statuses();
    if (statuses.get(pid)?.start !== start) {
        return [];
    }
    const tree: Who[] = [{ pid, start }];
    // Grows while it is traversed.
    for (const { pid: parent } of tree) {
        for (const [child, status] of statuses) {
            if (status.parent === parent && !tree.some((candidate) => candidate.pid === child)) {
                tree.push({ pid: child, start: status.start });
            }
        }
    }
    return tree;
}

/** Freezes it where it is: it keeps memory and ports, but does not advance. */
export async function pause(proc: Who, system: System) {
    const haltedOnes = new Set<number>();
    let ok = true;
    for (let passedOne = 0; passedOne < PASSES; passedOne++) {
        const freshItems = (await readTree(proc, system)).filter(({ pid }) => !haltedOnes.has(pid));
        if (freshItems.length === 0) {
            break;
        }
        for (const candidate of freshItems) {
            haltedOnes.add(candidate.pid);
            ok = (await system.announce(candidate.pid, "SIGSTOP")) && ok;
        }
    }
    return ok;
}

/** Goes on where it was. */
export async function resume(proc: Who, system: System) {
    // Children first, so whoever waits for them finds them running.
    const tree = (await readTree(proc, system)).reverse();
    const warnedOnes = await Promise.all(tree.map(({ pid }) => system.announce(pid, "SIGCONT")));
    return warnedOnes.every(Boolean);
}

/** Asks it to close and, if it does not in time, kills it. Returns whether nothing is left. */
export async function terminate(proc: Who, system: System, deadline = DEADLINE) {
    const tree = await readTree(proc, system);
    for (const { pid } of tree) {
        await system.announce(pid, "SIGTERM");
        // Paused it does not find out until it resumes.
        await system.announce(pid, "SIGCONT");
    }
    if ((await waitFor(tree, system, deadline)).length === 0) {
        return true;
    }
    await Promise.all((await stillLeft(tree, system)).map(({ pid }) => system.announce(pid, "SIGKILL")));
    return (await waitFor(tree, system, DEADLINE)).length === 0;
}

async function stillLeft(tree: readonly Who[], system: System) {
    const statuses = await system.statuses();
    return tree.filter(({ pid, start }) => {
        const status = statuses.get(pid);
        return status?.start === start && !status.finished;
    });
}

async function waitFor(tree: readonly Who[], system: System, deadline: number) {
    const end = Date.now() + deadline;
    let alive = await stillLeft(tree, system);
    while (alive.length > 0 && Date.now() < end) {
        await wait(EVERY);
        alive = await stillLeft(tree, system);
    }
    return alive;
}
