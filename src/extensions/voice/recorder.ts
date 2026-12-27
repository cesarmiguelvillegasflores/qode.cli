import { spawn } from "node:child_process";

// Records the microphone with what the system has: raw samples, 16 bits, one channel, which
// is what the transcribers take.

export const RATE = 16000;
// How long a recorder has to end once told to.
const GRACE = 1000;
// The loudest tenth of a second of a silent recording stays below this.
const QUIET = 150;

export type Command = [command: string, args: string[]];

/** The first recorder the system has, if any. */
export function recorderFor(platform: NodeJS.Platform, has: (command: string) => boolean): Command | undefined {
    const raw = ["-t", "raw", "-r", `${RATE}`, "-c", "1"];
    const recorders: Partial<Record<NodeJS.Platform, Command[]>> = {
        linux: [
            ["parecord", ["--raw", "--format=s16le", `--rate=${RATE}`, "--channels=1", "--latency-msec=100"]],
            ["arecord", ["-q", "-f", "S16_LE", ...raw]],
        ],
        darwin: [
            ["rec", ["-q", "-b", "16", "-e", "signed-integer", ...raw, "-"]],
            ["ffmpeg", ["-loglevel", "quiet", "-f", "avfoundation", "-i", ":default", "-ar", `${RATE}`, "-ac", "1", "-f", "s16le", "-"]],
        ],
    };
    return recorders[platform]?.find(([command]) => has(command));
}

export interface Recording {
    // Ends it and gives what was recorded.
    stop(): Promise<Buffer>;
}

/** `onFailure` is told if it ends by itself. */
export function record([command, args]: Command, onFailure: () => void): Recording {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    let isStopping = false;
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    const closed = new Promise<void>((resolve) => {
        child.on("close", () => resolve());
        child.on("error", () => resolve());
    });
    void closed.then(() => {
        if (!isStopping) {
            onFailure();
        }
    });
    return {
        async stop() {
            isStopping = true;
            child.kill("SIGINT");
            const force = setTimeout(() => child.kill("SIGKILL"), GRACE);
            await closed;
            clearTimeout(force);
            return Buffer.concat(chunks);
        },
    };
}

export const secondsOf = (samples: Buffer) => samples.length / (RATE * 2);

/** Whether something is heard: a transcriber makes up words from silence. */
export function hasSound(samples: Buffer) {
    const tenth = RATE / 10;
    for (let from = 0; from + 2 <= samples.length; from += tenth * 2) {
        const upTo = Math.min(from + tenth * 2, samples.length - 1);
        let squares = 0;
        let count = 0;
        for (let at = from; at < upTo; at += 2) {
            squares += samples.readInt16LE(at) ** 2;
            count++;
        }
        if (Math.sqrt(squares / count) > QUIET) {
            return true;
        }
    }
    return false;
}
