import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readMarker } from "../marker.ts";
import type { Marker } from "../marker.ts";
import { SHELLS } from "./shells.ts";
import { announceWithSignal } from "./types.ts";
import type { Statuses, System } from "./types.ts";

const COLUMNS = "pid=,ppid=,pgid=,stat=,lstart=";
// The environment variables of all the processes take up space.
const CAP = 64 * 1024 * 1024;

export type Ps = (args: string[]) => Promise<string>;

const ps: Ps = async (args) => {
    const { stdout } = await promisify(execFile)("/bin/ps", args, {
        maxBuffer: CAP,
        // The date, always the same; the letters, unescaped.
        env: { ...process.env, LC_ALL: undefined, LC_TIME: "C", LC_CTYPE: "en_US.UTF-8" },
    });
    return stdout;
};

/**
 * macOS has no `/proc`: `ps` tells it. It does not show the variables of the system's own
 * programs, like `/bin/bash`, so those are recognized by their group.
 */
export function createMacos(execute: Ps = ps): System {
    return {
        statuses: async () => readTable(await execute(["-axww", "-o", COLUMNS])).statuses,
        async marked() {
            const { statuses, leftovers } = readTable(await execute(["-axww", "-E", "-o", `${COLUMNS},command=`]));
            const markers = new Map<number, Marker>();
            for (const [pid, rest] of leftovers) {
                // The variables come after the command, separated by spaces.
                const marker = readMarker(rest.replaceAll(" ", "\0"));
                if (marker) {
                    markers.set(pid, marker);
                }
            }
            return { statuses, markers };
        },
        async orderList(pids) {
            if (pids.length === 0) {
                return new Map();
            }
            // If none is left, `ps` ends with an error.
            const table = await execute(["-ww", "-o", "pid=,command=", "-p", pids.join(",")]).catch(() => "");
            return new Map(
                [...table.matchAll(/^ *(\d+) (.+)$/gm)].map(([, pid, shellCommand]) => [Number(pid), separate(shellCommand!)]),
            );
        },
        announce: announceWithSignal,
    };
}

function readTable(table: string) {
    const statuses: Statuses = new Map();
    const leftovers = new Map<number, string>();
    // The date is five words: "Fri Dec 25 16:08:03 2026".
    for (const line of table.matchAll(/^ *(\d+) +(\d+) +(\d+) +(\S+) +(\S+ +\S+ +\S+ +\S+ +\d{4}) *(.*)$/gm)) {
        const [, pid, parent, group, letters, date, rest] = line as unknown as string[];
        const start = Date.parse(date!);
        statuses.set(Number(pid), {
            parent: Number(parent),
            group: Number(group),
            start,
            from: start,
            isPaused: letters!.startsWith("T"),
            finished: letters!.startsWith("Z"),
        });
        leftovers.set(Number(pid), rest!);
    }
    return { statuses, leftovers };
}

// `ps` joins the arguments: all that matters is separating a shell's command.
function separate(shellCommand: string) {
    const [, program, rest] = /^(\S+) -c (.*)$/.exec(shellCommand) ?? [];
    return program && SHELLS.test(program) ? [program, "-c", rest!] : shellCommand.trimEnd().split(" ");
}
