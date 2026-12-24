import type { Estado } from "./estado.ts";
import type { PasoLeccion } from "./lecciones.ts";

// Por dónde va una lección. No sabe nada de la pantalla: con cada estado
// salta los pasos que ya se cumplen, así que si el usuario se adelanta, null
// lo alcanza. Los pasos sin condición son de explicar: avanzan con Enter.
export class Guion {
    readonly pasos: readonly PasoLeccion[];
    private indice = 0;

    constructor(pasos: readonly PasoLeccion[]) {
        this.pasos = pasos;
    }

    get numero() {
        return this.indice;
    }

    get paso(): PasoLeccion | undefined {
        return this.pasos[this.indice];
    }

    get terminado() {
        return this.indice >= this.pasos.length;
    }

    // Si el paso se termina con Enter, no con algo que haga el usuario.
    get esManual() {
        return this.paso !== undefined && this.paso.hecho === undefined;
    }

    // Salta los pasos con condición que ya se cumplen y los que no tienen
    // sentido por lo que el usuario se saltó. Dice si avanzó.
    avanzar(estado: Estado): boolean {
        const antes = this.indice;
        while (this.paso && (this.paso.si?.(estado) === false || this.paso.hecho?.(estado))) {
            this.indice++;
        }
        return this.indice !== antes;
    }

    // Enter en un paso de explicar.
    seguir() {
        if (this.esManual) {
            this.indice++;
        }
    }

    // Pasa al siguiente sin esperar.
    saltar() {
        if (!this.terminado) {
            this.indice++;
        }
    }

    // Vuelve al paso de explicar anterior: los de hacer algo se volverían a
    // saltar solos si ya se cumplen.
    atras() {
        for (let i = this.indice - 1; i >= 0; i--) {
            if (this.pasos[i]!.hecho === undefined) {
                this.indice = i;
                return;
            }
        }
    }
}
