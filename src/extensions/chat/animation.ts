import type { Activity } from "../../shared/activity.ts";
import { OBJECT_WIDTH, frameOf } from "./poses.ts";

// El sitio del objeto se abre y se cierra una columna por paso, para que el chat
// se corra en vez de saltar.
const STEP = 25;

// La pose de null mientras el agente trabaja. El reloj solo corre si hay algo que
// mover, y solo pide dibujar cuando cambia lo que se ve.
export class Animation {
    private readonly redraw: () => void;
    // Si no se puede (null está fuera, hay una pregunta), null vuelve a estar quieto.
    private readonly allowedOne: () => boolean;
    private requestedOne: Activity | undefined;
    private shownOne: Activity | undefined;
    private start = 0;
    private frameImage = 0;
    private clock: ReturnType<typeof setInterval> | undefined;
    // Columnas abiertas para el objeto, de 0 a ANCHO_OBJETO.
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
        // Al cerrarse conserva la última pose, que se va con el sitio.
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
