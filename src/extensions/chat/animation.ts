import type { Activity } from "../../shared/activity.ts";
import { OBJECT_WIDTH, frameOf } from "../../shared/null/poses.ts";

// The object's space opens and closes one column per step, so the chat slides instead of
// jumping.
const STEP = 25;

// null's pose while the agent works. The clock only runs if there is something to move, and
// only asks to draw when what is seen changes.
export class Animation {
    private readonly redraw: () => void;
    // If it cannot be done (null is out, there is a question), null goes back to standing
    // still.
    private readonly allowedOne: () => boolean;
    private requestedOne: Activity | undefined;
    private shownOne: Activity | undefined;
    private start = 0;
    private frameImage = 0;
    private clock: ReturnType<typeof setInterval> | undefined;
    // Columns open for the object, from 0 to OBJECT_WIDTH.
    columnCount = 0;

    constructor(redraw: () => void, allowedOne: () => boolean) {
        this.redraw = redraw;
        this.allowedOne = allowedOne;
    }

    get activity() {
        return this.shownOne;
    }

    get elapsed() {
        return Date.now() - this.start;
    }

    put(activity: Activity | undefined) {
        this.requestedOne = activity;
        if (activity) {
            this.clock ??= setInterval(() => this.advance(), STEP);
        }
    }

    close() {
        clearInterval(this.clock);
        this.clock = undefined;
        this.requestedOne = undefined;
        this.shownOne = undefined;
        this.columnCount = 0;
    }

    private advance() {
        const active = this.allowedOne() ? this.requestedOne : undefined;
        let change = false;
        // While closing it keeps the last pose, which leaves with the space.
        if (active && active !== this.shownOne) {
            this.shownOne = active;
            this.start = Date.now();
            this.frameImage = 0;
            change = true;
        }
        const columnCount = Math.max(0, Math.min(OBJECT_WIDTH, this.columnCount + (active ? 1 : -1)));
        if (columnCount !== this.columnCount) {
            this.columnCount = columnCount;
            change = true;
        }
        if (columnCount === 0) {
            this.shownOne = undefined;
            if (!this.requestedOne) {
                this.close();
            }
        }
        if (this.shownOne) {
            const frameImage = frameOf(this.shownOne, this.elapsed);
            change ||= frameImage !== this.frameImage;
            this.frameImage = frameImage;
        }
        if (change) {
            this.redraw();
        }
    }
}
