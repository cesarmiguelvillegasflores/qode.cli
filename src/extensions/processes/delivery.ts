// Making the notice of a finished job reach the agent. Sending it is not enough: with Esc, pi
// empties what it has queued, and during a compaction it cannot start a turn.

import type { JobEnd } from "./jobs.ts";

const RETRY = 1000;

export interface Target {
    // `wake` starts a turn if the agent is stopped.
    send: (end: JobEnd, wake: boolean) => void;
    // Neither working nor compacting.
    idle: () => boolean;
}

export class Delivery {
    private readonly target: Target;
    private working = false;
    // Sent to wake it and not yet seen in the conversation.
    private readonly onTheWay = new Map<number, JobEnd>();
    private readonly clocks = new Set<NodeJS.Timeout>();

    constructor(target: Target) {
        this.target = target;
    }

    deliver(end: JobEnd) {
        // The user already knows they ended it: it is told with the next turn.
        if (end.status === "stopped") {
            this.target.send(end, false);
            return;
        }
        // Stopped and not free, it is compacting.
        if (!this.working && !this.target.idle()) {
            const clock = setTimeout(() => {
                this.clocks.delete(clock);
                this.deliver(end);
            }, RETRY).unref();
            this.clocks.add(clock);
            return;
        }
        this.onTheWay.set(end.id, end);
        this.target.send(end, true);
    }

    starts() {
        this.working = true;
    }

    arrived(id: number) {
        this.onTheWay.delete(id);
    }

    settles(interrupted: boolean) {
        this.working = false;
        if (!interrupted) {
            return;
        }
        // They were lost with the queue. Without waking it, as the user has just stopped it.
        for (const end of this.onTheWay.values()) {
            this.target.send(end, false);
        }
        this.onTheWay.clear();
    }

    close() {
        this.clocks.forEach(clearTimeout);
        this.clocks.clear();
    }
}
