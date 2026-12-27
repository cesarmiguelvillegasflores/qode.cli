// With less, the datum is not reliable: the reply arrived almost all at once.
const MIN_MS = 250;

// What matters of a finished message.
export interface Reply {
    stopReason?: string;
    usage?: { output?: number };
}

// The tokens per second at which the model wrote its last reply. The clock starts with the
// first thing it writes, so it does not count how long it takes to read the message. A reply
// that is cut off, has an error or arrives all at once leaves the previous measure.
export function createSpeedometer(now: () => number = () => performance.now()) {
    let from: number | undefined;
    let speed: number | null = null;
    return {
        get speed() {
            return speed;
        },
        start() {
            from = undefined;
        },
        write() {
            from ??= now();
        },
        terminate({ stopReason, usage }: Reply) {
            const ms = from === undefined ? 0 : now() - from;
            const tokens = usage?.output ?? 0;
            from = undefined;
            if (stopReason !== "error" && stopReason !== "aborted" && ms >= MIN_MS && tokens > 0) {
                speed = tokens / (ms / 1000);
            }
        },
        // With another model, the measure is no longer valid.
        forget() {
            from = undefined;
            speed = null;
        },
    };
}
