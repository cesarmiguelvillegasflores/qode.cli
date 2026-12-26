import { setTimeout as wait } from "node:timers/promises";
import type { ProcessInfo } from "../../shared/processes.ts";
import type { System } from "./platforms/types.ts";

// Lo que se le deja para cerrar bien antes de matarlo.
const DEADLINE = 3000;
const EVERY = 100;
// Al parar un árbol pueden nacer hijos que no estaban en la primera lectura.
const PASSES = 3;

type Who = Pick<ProcessInfo, "pid" | "start">;

/**
 * Un proceso con todo lo que lanzó, de arriba abajo. Vacío si ya no está: otro puede
 * tener ahora su número, pero no su momento de inicio.
 */
async function readTree({ pid, start }: Who, system: System): Promise<Who[]> {
    const statuses = await system.statuses();
    if (statuses.get(pid)?.start !== start) {
        return [];
    }
    const tree: Who[] = [{ pid, start }];
    // Crece mientras se recorre.
    for (const { pid: parent } of tree) {
        for (const [child, status] of statuses) {
            if (status.parent === parent && !tree.some((candidate) => candidate.pid === child)) {
                tree.push({ pid: child, start: status.start });
            }
        }
    }
    return tree;
}

/** Lo congela donde está: conserva la memoria y los puertos, pero no avanza. */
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

/** Sigue por donde iba. */
export async function resume(proc: Who, system: System) {
    // Los hijos primero, para que quien los espera los encuentre en marcha.
    const tree = (await readTree(proc, system)).reverse();
    const warnedOnes = await Promise.all(tree.map(({ pid }) => system.announce(pid, "SIGCONT")));
    return warnedOnes.every(Boolean);
}

/** Le pide que se cierre y, si no lo hace a tiempo, lo mata. Devuelve si ya no queda nada. */
export async function terminate(proc: Who, system: System, deadline = DEADLINE) {
    const tree = await readTree(proc, system);
    for (const { pid } of tree) {
        await system.announce(pid, "SIGTERM");
        // En pausa no se entera hasta que sigue.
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
