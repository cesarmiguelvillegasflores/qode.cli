import type { Actividad } from "../../comun/actividad.ts";
import { ANCHO_OBJETO, fotogramaDe } from "./poses.ts";

// El sitio del objeto se abre y se cierra una columna por paso, para que el chat
// se corra en vez de saltar.
const PASO = 25;

// La pose de null mientras el agente trabaja. El reloj solo corre si hay algo que
// mover, y solo pide dibujar cuando cambia lo que se ve.
export class Animacion {
    private readonly redibujar: () => void;
    // Si no se puede (null está fuera, hay una pregunta), null vuelve a estar quieto.
    private readonly permitida: () => boolean;
    private pedida: Actividad | undefined;
    private mostrada: Actividad | undefined;
    private inicio = 0;
    private fotograma = 0;
    private reloj: ReturnType<typeof setInterval> | undefined;
    // Columnas abiertas para el objeto, de 0 a ANCHO_OBJETO.
    columnas = 0;

    constructor(redibujar: () => void, permitida: () => boolean) {
        this.redibujar = redibujar;
        this.permitida = permitida;
    }

    get actividad() {
        return this.mostrada;
    }

    get transcurrido() {
        return Date.now() - this.inicio;
    }

    poner(actividad: Actividad | undefined) {
        this.pedida = actividad;
        if (actividad) {
            this.reloj ??= setInterval(() => this.avanzar(), PASO);
        }
    }

    cerrar() {
        clearInterval(this.reloj);
        this.reloj = undefined;
        this.pedida = undefined;
        this.mostrada = undefined;
        this.columnas = 0;
    }

    private avanzar() {
        const activa = this.permitida() ? this.pedida : undefined;
        let cambio = false;
        // Al cerrarse conserva la última pose, que se va con el sitio.
        if (activa && activa !== this.mostrada) {
            this.mostrada = activa;
            this.inicio = Date.now();
            this.fotograma = 0;
            cambio = true;
        }
        const columnas = Math.max(0, Math.min(ANCHO_OBJETO, this.columnas + (activa ? 1 : -1)));
        if (columnas !== this.columnas) {
            this.columnas = columnas;
            cambio = true;
        }
        if (columnas === 0) {
            this.mostrada = undefined;
            if (!this.pedida) {
                this.cerrar();
            }
        }
        if (this.mostrada) {
            const fotograma = fotogramaDe(this.mostrada, this.transcurrido);
            cambio ||= fotograma !== this.fotograma;
            this.fotograma = fotograma;
        }
        if (cambio) {
            this.redibujar();
        }
    }
}
