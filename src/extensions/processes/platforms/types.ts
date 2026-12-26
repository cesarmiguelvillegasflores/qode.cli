import type { Marker } from "../marker.ts";

export interface Status {
    parent: number;
    // As the system counts it. With the number, it tells a process apart from any other.
    start: number;
    // In milliseconds since 1970.
    from: number;
    isPaused: boolean;
    // It already ended, but its parent has not collected it yet.
    finished: boolean;
    // Shared by a command and what it launches. Only where needed to recognize them.
    group?: number;
}

export type Statuses = Map<number, Status>;

export type Signal = "SIGSTOP" | "SIGCONT" | "SIGTERM" | "SIGKILL";

/** What each operating system does its own way. */
export interface System {
    /** All the processes, by their number. */
    statuses(): Promise<Statuses>;
    /** The same, and the mark of those that show it. */
    marked(): Promise<{ statuses: Statuses; markers: Map<number, Marker> }>;
    /** The program and its arguments. Those that have just ended are missing. */
    orderList(pids: readonly number[]): Promise<Map<number, string[]>>;
    /** false if it does not allow it. Being gone already is not a failure. */
    announce(pid: number, signalFlag: Signal): Promise<boolean>;
}

/** The signals of Linux and macOS. */
export async function announceWithSignal(pid: number, signalFlag: NodeJS.Signals) {
    try {
        process.kill(pid, signalFlag);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
    }
}
