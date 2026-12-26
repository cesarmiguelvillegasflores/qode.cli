// Que el aviso de un trabajo terminado llegue al agente. No basta con mandarlo: con Esc,
// Pi vacía lo que tiene en cola, y durante una compactación no puede empezar un turno.

import type { Fin } from "./trabajos.ts";

const REINTENTO = 1000;

export interface Destino {
    // `despertar` empieza un turno si el agente está parado.
    enviar: (fin: Fin, despertar: boolean) => void;
    // Ni trabajando ni compactando.
    ocioso: () => boolean;
}

export class Entrega {
    private readonly destino: Destino;
    private trabajando = false;
    // Mandados a despertar y aún sin ver en la conversación.
    private readonly enCamino = new Map<number, Fin>();
    private readonly relojes = new Set<NodeJS.Timeout>();

    constructor(destino: Destino) {
        this.destino = destino;
    }

    entregar(fin: Fin) {
        // Ya sabe el usuario que lo terminó: se cuenta con el siguiente turno.
        if (fin.estado === "detenido") {
            this.destino.enviar(fin, false);
            return;
        }
        // Parado y sin estar libre, está compactando.
        if (!this.trabajando && !this.destino.ocioso()) {
            const reloj = setTimeout(() => {
                this.relojes.delete(reloj);
                this.entregar(fin);
            }, REINTENTO).unref();
            this.relojes.add(reloj);
            return;
        }
        this.enCamino.set(fin.id, fin);
        this.destino.enviar(fin, true);
    }

    empieza() {
        this.trabajando = true;
    }

    llego(id: number) {
        this.enCamino.delete(id);
    }

    asienta(interrumpido: boolean) {
        this.trabajando = false;
        if (!interrumpido) {
            return;
        }
        // Se perdieron con la cola. Sin despertarlo, que el usuario acaba de pararlo.
        for (const fin of this.enCamino.values()) {
            this.destino.enviar(fin, false);
        }
        this.enCamino.clear();
    }

    cerrar() {
        this.relojes.forEach(clearTimeout);
        this.relojes.clear();
    }
}
