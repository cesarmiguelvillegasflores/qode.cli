import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { readMarker } from "../marker.ts";
import type { Marker } from "../marker.ts";
import type { Statuses, System } from "./types.ts";

const HELPER = fileURLToPath(new URL("windows.ps1", import.meta.url));
// The first reply takes a while: PowerShell starts and compiles.
const DEADLINE = 30_000;
// If an antivirus or a policy prevents it, insisting is no use.
const ATTEMPTS = 3;

export type AskQuestion = (question: string) => Promise<unknown>;

// [pid, parent, start, paused]
type Row = [number, number, number, boolean];

/**
 * Windows has no signals and no command shows another process's variables. `windows.ps1` does
 * it, and stays open: starting it on each read would cost more.
 */
export function createWindows(askQuestion: AskQuestion = createHelper()): System {
    const readStatuses = (rows: Row[]): Statuses => {
        const starts = new Map(rows.map(([pid, , start]) => [pid, start]));
        return new Map(
            rows.map(([pid, parent, start, isPaused]) => {
                // It keeps its parent's number even if that one ends, and a newer one may have
                // it already.
                const isItsParent = (starts.get(parent) ?? Infinity) <= start;
                return [pid, { parent: isItsParent ? parent : 0, start, from: start, isPaused, finished: false }];
            }),
        );
    };
    return {
        statuses: async () => readStatuses((await askQuestion("statuses")) as Row[]),
        async marked() {
            const [rows, environments] = (await askQuestion("marked")) as [Row[], [number, string][]];
            const markers = new Map<number, Marker>();
            for (const [pid, environment] of environments) {
                const marker = readMarker(environment);
                if (marker) {
                    markers.set(pid, marker);
                }
            }
            return { statuses: readStatuses(rows), markers };
        },
        async orderList(pids) {
            if (pids.length === 0) {
                return new Map();
            }
            const orderList = (await askQuestion(`commands ${pids.join(" ")}`)) as [number, string][];
            return new Map(orderList.filter(([, shellCommand]) => shellCommand !== "").map(([pid, shellCommand]) => [pid, separate(shellCommand)]));
        },
        // There is no way to ask a console program to close: ending it is killing it.
        announce: async (pid, signalFlag) =>
            (await askQuestion(`${{ SIGSTOP: "stop", SIGCONT: "resume", SIGTERM: "kill", SIGKILL: "kill" }[signalFlag]} ${pid}`)) ===
            true,
    };
}

// '"C:\Program Files\x.exe" one "two three"'. Inside quotes, \" is a quote.
function separate(shellCommand: string) {
    return [...shellCommand.matchAll(/(?:"(?:\\"|[^"])*"?|[^\s"])+/g)].map(([part]) =>
        part.replace(/\\"|"/g, (quoteChar) => (quoteChar === '"' ? "" : '"')),
    );
}

// Each question is a line and its answer, another in JSON. It answers in order.
export function createHelper(
    program = "powershell.exe",
    args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", HELPER],
): AskQuestion {
    interface Waiting {
        ok: (reply: unknown) => void;
        wrong: (error: Error) => void;
    }
    let isOpen: { proc: ChildProcess; waits: Waiting[] } | undefined;
    let failures = 0;

    const open = () => {
        if (failures >= ATTEMPTS) {
            throw new Error("PowerShell is not responding");
        }
        const proc = spawn(program, args, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
        const current = { proc, waits: [] as Waiting[] };
        const fall = () => {
            if (isOpen === current) {
                isOpen = undefined;
                failures++;
            }
            current.waits.splice(0).forEach(({ wrong }) => wrong(new Error("PowerShell closed")));
        };
        proc.once("error", fall);
        proc.once("exit", fall);
        proc.stdin.on("error", () => {});
        createInterface({ input: proc.stdout }).on("line", (line) => {
            const waiting = current.waits.shift();
            try {
                const reply: unknown = JSON.parse(line);
                failures = 0;
                waiting?.ok(reply);
            } catch (error) {
                waiting?.wrong(error as Error);
            }
        });
        // It must not keep qode from exiting. When qode does, its input closes, and with it the
        // helper.
        proc.unref();
        for (const channel of [proc.stdin, proc.stdout]) {
            (channel as unknown as { unref?: () => void }).unref?.();
        }
        return current;
    };

    return (question) =>
        new Promise((ok, wrong) => {
            const current = (isOpen ??= open());
            const clock = setTimeout(() => current.proc.kill(), DEADLINE).unref();
            current.waits.push({
                ok: (reply) => {
                    clearTimeout(clock);
                    ok(reply);
                },
                wrong: (error) => {
                    clearTimeout(clock);
                    wrong(error);
                },
            });
            current.proc.stdin!.write(`${question}\n`);
        });
}
