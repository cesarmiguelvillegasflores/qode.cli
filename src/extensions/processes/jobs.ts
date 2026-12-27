// The commands the agent launches without waiting for them (bash_background). Here they run and
// how they ended is collected; `delivery.ts` takes care of letting the agent know.

import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { truncateTail } from "@earendil-works/pi-coding-agent";
import type { BashOperations } from "@earendil-works/pi-coding-agent";

// What the model is told of the end of the output; the rest it reads from the file.
const LINES = 30;
const BYTES = 4000;
// What is kept in memory to get them out.
const TAIL = 16 * 1024;

export type Status = "ok" | "error" | "deadline" | "stopped";

/** How a job ended. */
export interface JobEnd {
    id: number;
    command: string;
    status: Status;
    // Without it, it never exited: the deadline passed or it could not run.
    code?: number;
    seconds: number;
    // The last lines.
    output: string;
    // The file with all the output.
    log: string;
}

export interface Assignment {
    // The one the model asked for.
    command: string;
    // The one that runs, with the settings' prefix.
    shellCommand: string;
    folder: string;
    environment: (id: number) => NodeJS.ProcessEnv;
    execute: BashOperations["exec"];
    // In seconds.
    deadline?: number;
}

interface Underway {
    control: AbortController;
    // Whether the conversation that asked for it is still open.
    notifies: boolean;
    // The user ended it from the panel.
    stopped: boolean;
}

export class Jobs {
    private next = 1;
    private readonly underway = new Map<number, Underway>();
    // Those that finish while nobody is listening, as during /reload.
    private pendingOnes: JobEnd[] = [];
    private subscriber: ((end: JobEnd) => void) | undefined;
    private folder: string | undefined;

    launch({ command, shellCommand, folder, environment, execute, deadline }: Assignment) {
        // Only for the user: the output may hold secrets.
        this.folder ??= mkdtempSync(join(tmpdir(), "qode-jobs-"));
        const id = this.next++;
        const log = join(this.folder, `job-${id}.log`);
        const file = createWriteStream(log, { mode: 0o600 });
        // If it cannot be written, what is kept in memory remains.
        file.on("error", () => {});
        const job: Underway = { control: new AbortController(), notifies: true, stopped: false };
        this.underway.set(id, job);

        const start = Date.now();
        let queue: Buffer = Buffer.alloc(0);
        const finish = async (status: Status, code?: number, reason?: string) => {
            await new Promise<void>((ready) => file.end(() => ready()));
            this.underway.delete(id);
            // Without a conversation waiting for it, or because qode is closing.
            if (!job.notifies || job.control.signal.aborted) {
                return;
            }
            const text = stripVTControlCharacters(queue.toString("utf8")).replace(/\r\n?/g, "\n").trimEnd();
            const output = truncateTail(text, { maxLines: LINES, maxBytes: BYTES }).content;
            this.deliver({
                id,
                command,
                status: job.stopped ? "stopped" : status,
                ...(code !== undefined && { code }),
                seconds: Math.round((Date.now() - start) / 1000),
                output: [output, reason].filter(Boolean).join("\n"),
                log,
            });
        };

        void execute(shellCommand, folder, {
            onData: (data) => {
                file.write(data);
                queue = Buffer.concat([queue, data]).subarray(-TAIL);
            },
            signal: job.control.signal,
            env: environment(id),
            ...(deadline !== undefined && { timeout: deadline }),
        }).then(
            ({ exitCode }) => finish(exitCode === 0 ? "ok" : "error", exitCode ?? undefined),
            (error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                return message.startsWith("timeout:") ? finish("deadline") : finish("error", undefined, message);
            },
        );
        return { id, log };
    }

    /** Who learns of those that finish; `undefined` while there is nobody. */
    listen(subscriber: ((end: JobEnd) => void) | undefined) {
        this.subscriber = subscriber;
        if (subscriber) {
            this.pendingOnes.splice(0).forEach(subscriber);
        }
    }

    /** The conversation was closed: they keep running, but no longer notify. */
    forget() {
        this.pendingOnes = [];
        for (const job of this.underway.values()) {
            job.notifies = false;
        }
    }

    /** Whether the user ends it, so as not to count it as a failure. */
    stop(id: number, stopped = true) {
        const job = this.underway.get(id);
        if (job) {
            job.stopped = stopped;
        }
    }

    /** On leaving qode: ends them and deletes their outputs. */
    close() {
        this.forget();
        for (const { control } of this.underway.values()) {
            control.abort();
        }
        if (this.folder) {
            try {
                rmSync(this.folder, { recursive: true, force: true, maxRetries: 3 });
            } catch {
                // On Windows, something may still have it open: it does not keep qode from
                // exiting.
            }
            this.folder = undefined;
        }
    }

    private deliver(end: JobEnd) {
        if (this.subscriber) {
            this.subscriber(end);
        } else {
            this.pendingOnes.push(end);
        }
    }
}
