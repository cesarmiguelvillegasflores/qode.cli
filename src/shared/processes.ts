// The background processes: what keeps running after the command that launched it ends, like a
// local server. The `processes` extension looks for them and `sidebar` draws them. They talk
// through `pi.events`.

export interface ProcessInfo {
    pid: number;
    // When it started, as the system counts it: with the number, it tells it apart from any
    // other.
    start: number;
    command: string;
    // When it started, in milliseconds since 1970.
    from: number;
    isPaused: boolean;
    // The bash_background one that launched it, if it was this qode.
    job?: number;
}

// The list changed; empty if there is none.
export const PROCESSES_EVENT = "qode:processes-changed";
export interface ProcessesNotice {
    processes: readonly ProcessInfo[];
}

// Open the panel to manage them, with that one chosen (`processes` extension).
export const SHOW_PROCESSES_EVENT = "qode:show-processes";
export interface ShowProcessesNotice {
    pid?: number;
}
