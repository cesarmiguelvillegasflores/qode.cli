import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { readMarker } from "../marker.ts";
import type { Marker } from "../marker.ts";
import { announceWithSignal } from "./types.ts";
import type { Status, Statuses, System } from "./types.ts";

// A process's start is in hundredths since the system booted.
const MS_PER_TICK = 10;

/** Linux tells everything in files, in `/proc`. */
export function createLinux(root = "/proc"): System {
    // undefined if it belongs to another user or has just ended.
    const read = (pid: number, file: string) =>
        readFile(join(root, String(pid), file), "utf8").catch(() => undefined);

    async function statuses(): Promise<Statuses> {
        const startupState = Date.now() - parseFloat(await readFile(join(root, "uptime"), "utf8")) * 1000;
        const pids = (await readdir(root)).filter((name) => /^\d+$/.test(name)).map(Number);
        const readItems = await Promise.all(
            pids.map(async (pid) => [pid, readStatus((await read(pid, "stat")) ?? "", startupState)] as const),
        );
        return new Map(readItems.filter((pair): pair is [number, Status] => pair[1] !== undefined));
    }

    return {
        statuses,
        async marked() {
            const allItems = await statuses();
            const markers = new Map<number, Marker>();
            await Promise.all(
                [...allItems.keys()].map(async (pid) => {
                    const marker = readMarker((await read(pid, "environ")) ?? "");
                    if (marker) {
                        markers.set(pid, marker);
                    }
                }),
            );
            return { statuses: allItems, markers };
        },
        async orderList(pids) {
            const orderList = new Map<number, string[]>();
            for (const pid of pids) {
                const shellCommand = await read(pid, "cmdline");
                if (shellCommand) {
                    orderList.set(pid, shellCommand.replace(/\0+$/, "").split("\0"));
                }
            }
            return orderList;
        },
        announce: announceWithSignal,
    };
}

// "pid (name) state parent …". The name can contain spaces and parentheses.
function readStatus(stat: string, startupState: number): Status | undefined {
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const [parent, start] = [Number(fields[1]), Number(fields[19])];
    return parent >= 0 && start >= 0
        ? {
              parent,
              start,
              from: startupState + start * MS_PER_TICK,
              isPaused: fields[0] === "T",
              finished: fields[0] === "Z",
          }
        : undefined;
}
