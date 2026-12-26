// Que el aviso de un trabajo terminado llegue al agente. No basta con mandarlo: con Esc,
// Pi vacía lo que tiene en cola, y durante una compactación no puede empezar un turno.

import type { JobEnd } from "./jobs.ts";

const RETRY = 1000;

export interface Target {
    // `despertar` empieza un turno si el agente está parado.
    send: (end: JobEnd, wake: boolean) => void;
    // Ni trabajando ni compactando.
    idle: () => boolean;
}

export class Delivery {
    private readonly target: Target;
    private working = false;
    // Mandados a despertar y aún sin ver en la conversación.
    private readonly onTheWay = new Map<number, JobEnd>();
    private readonly clocks = new Set<NodeJS.Timeout>();

    constructor(target: Target) {
        this.target = target;
    }

    deliver(end: JobEnd) {
        // Ya sabe el usuario que lo terminó: se cuenta con el siguiente turno.
        if (end.status === "stopped") {
            this.target.send(end, false);
            return;
        }
        // Parado y sin estar libre, está compactando.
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
        // Se perdieron con la cola. Sin despertarlo, que el usuario acaba de pararlo.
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
