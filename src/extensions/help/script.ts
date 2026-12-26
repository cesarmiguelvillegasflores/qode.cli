import type { State } from "./state.ts";
import type { LessonStep } from "./lessons.ts";

// Por dónde va una lección. No sabe nada de la pantalla: con cada estado
// salta los pasos que ya se cumplen, así que si el usuario se adelanta, null
// lo alcanza. Los pasos sin condición son de explicar: avanzan con Enter.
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

    // Si el paso se termina con Enter, no con algo que haga el usuario.
    get isManual() {
        return this.step !== undefined && this.step.done === undefined;
    }

    // Salta los pasos con condición que ya se cumplen y los que no tienen
    // sentido por lo que el usuario se saltó. Dice si avanzó.
    advance(status: State): boolean {
        const before = this.index;
        while (this.step && (this.step.onlyIf?.(status) === false || this.step.done?.(status))) {
            this.index++;
        }
        return this.index !== before;
    }

    // Enter en un paso de explicar.
    follow() {
        if (this.isManual) {
            this.index++;
        }
    }

    // Pasa al siguiente sin esperar.
    skip() {
        if (!this.ended) {
            this.index++;
        }
    }

    // Vuelve al paso de explicar anterior: los de hacer algo se volverían a
    // saltar solos si ya se cumplen.
    back() {
        for (let i = this.index - 1; i >= 0; i--) {
            if (this.steps[i]!.done === undefined) {
                this.index = i;
                return;
            }
        }
    }
}
