import type { State } from "./state.ts";
import type { LessonStep } from "./lessons.ts";

// Where a lesson is up to. It knows nothing about the screen: with each state it skips the
// steps already met, so if the user gets ahead, null catches up. Steps without a condition are
// for explaining: they advance with Enter.
export class Script {
    readonly steps: readonly LessonStep[];
    private index = 0;

    constructor(steps: readonly LessonStep[]) {
        this.steps = steps;
    }

    get num() {
        return this.index;
    }

    get step(): LessonStep | undefined {
        return this.steps[this.index];
    }

    get ended() {
        return this.index >= this.steps.length;
    }

    // Whether the step ends with Enter, not with something the user does.
    get isManual() {
        return this.step !== undefined && this.step.done === undefined;
    }

    // Skips the steps with a condition already met and those that make no sense because of what
    // the user skipped. Says whether it advanced.
    advance(status: State): boolean {
        const before = this.index;
        while (this.step && (this.step.onlyIf?.(status) === false || this.step.done?.(status))) {
            this.index++;
        }
        return this.index !== before;
    }

    // Enter on an explaining step.
    follow() {
        if (this.isManual) {
            this.index++;
        }
    }

    // Moves to the next one without waiting.
    skip() {
        if (!this.ended) {
            this.index++;
        }
    }

    // Goes back to the previous explaining step: those for doing something would skip
    // themselves again if already met.
    back() {
        for (let i = this.index - 1; i >= 0; i--) {
            if (this.steps[i]!.done === undefined) {
                this.index = i;
                return;
            }
        }
    }
}
