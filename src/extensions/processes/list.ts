import { basename, win32 } from "node:path";
import type { ProcessInfo } from "../../shared/processes.ts";
import type { Marker } from "./marker.ts";
import { SHELLS } from "./platforms/shells.ts";
import type { Status, Statuses, System } from "./platforms/types.ts";

interface Data extends Status {
    pid: number;
    args: string[];
    job?: number;
}

/**
 * This project's commands still running in the background, oldest first. Of those others
 * launch, like npm, only the top one. Also those left by a qode already closed.
 */
export async function readProcesses(project: string, system: System): Promise<ProcessInfo[]> {
    const { statuses, markers } = await system.marked();
    const ours = [...extend(statuses, markers)].filter(
        ([pid, marker]) =>
            marker.project === project &&
            !statuses.get(pid)!.finished &&
            (marker.job !== undefined || !inForeground(pid, marker, statuses)),
    );
    const orderList = await system.orderList(ours.map(([pid]) => pid));
    const theirItems = ours.flatMap(([pid, marker]): Data[] => {
        const args = orderList.get(pid);
        // A job's number only means something in the qode that launched it.
        const job = marker.qode === process.pid ? marker.job : undefined;
        return args ? [{ pid, ...statuses.get(pid)!, args, ...(job && { job }) }] : [];
    });
    const childrenOf = (pid: number) => theirItems.filter(({ parent }) => parent === pid);
    return theirItems
        .filter(({ parent }) => !theirItems.some(({ pid }) => pid === parent))
        .sort((a, b) => a.start - b.start || a.pid - b.pid)
        .map((data) => ({
            pid: data.pid,
            start: data.start,
            command: describe(data, childrenOf, project),
            from: data.from,
            isPaused: data.isPaused,
            ...(data.job && { job: data.job }),
        }));
}

// What it launched and what is in its group also belongs to a command, even if the mark is not
// seen on them.
function extend(statuses: Statuses, markers: ReadonlyMap<number, Marker>) {
    const all = new Map([...markers].filter(([pid]) => statuses.has(pid)));
    const groups = new Map<number, Marker>();
    const theirs = statuses.get(process.pid)?.group;
    for (const [pid, marker] of all) {
        const group = statuses.get(pid)!.group;
        // Never qode's own: it would put in what does not belong to a command.
        if (group !== undefined && group !== theirs) {
            groups.set(group, marker);
        }
    }
    const childList = new Map<number, number[]>();
    for (const [pid, { parent, group }] of statuses) {
        childList.set(parent, [...(childList.get(parent) ?? []), pid]);
        const marker = group === undefined ? undefined : groups.get(group);
        if (marker && !all.has(pid)) {
            all.set(pid, marker);
        }
    }
    // Grows while it is traversed.
    for (const [pid, marker] of all) {
        for (const child of childList.get(pid) ?? []) {
            if (!all.has(child)) {
                all.set(child, marker);
            }
        }
    }
    return all;
}

// If it hangs from the qode that launched it, its command has not ended yet.
function inForeground(pid: number, { qode }: Marker, statuses: Statuses) {
    const seenItems = new Set<number>();
    for (let current = pid; current > 1 && !seenItems.has(current); ) {
        if (current === qode) {
            return true;
        }
        seenItems.add(current);
        const status = statuses.get(current);
        if (!status) {
            // It has just ended: it will be known in the next read.
            return true;
        }
        current = status.parent;
    }
    return false;
}

// With "cd web && npm run dev &" a shell is left waiting for npm: npm is what matters.
function describe(data: Data, childrenOf: (pid: number) => Data[], project: string): string {
    const [program = "", ...rest] = data.args;
    const shellCommand = rest[0] === "-c" && SHELLS.test(program) ? rest[1] : undefined;
    if (shellCommand !== undefined) {
        const [child, ...others] = childrenOf(data.pid);
        return child && others.length === 0 ? describe(child, childrenOf, project) : shellCommand.trim();
    }
    // A program can change its command line to a title, like "npm run dev".
    const visible = [nameIt(program), ...rest];
    // On Windows it cannot, and npm is seen as "node …\npm-cli.js run dev".
    const [, npm] = visible[0] === "node" ? (/[\\/](npm|npx)-cli\.js$/.exec(rest[0] ?? "") ?? []) : [];
    return (npm ? [npm, ...rest.slice(1)] : visible)
        .join(" ")
        .replaceAll(`${project}/`, "")
        .replaceAll(`${project}\\`, "")
        .trim();
}

function nameIt(program: string) {
    if (/^[a-z]:[\\/]|\.exe$/i.test(program)) {
        return win32.basename(program).replace(/\.exe$/i, "");
    }
    return program.startsWith("/") ? basename(program) : program;
}
