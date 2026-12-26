import type { Actividad } from "../../shared/activity.ts";
import { HERRAMIENTA_PLAN } from "../../shared/mode.ts";
import { HERRAMIENTA_PREGUNTA } from "../../shared/question.ts";
import { HERRAMIENTA_SEGUNDO_PLANO } from "../../shared/shell.ts";
import { HERRAMIENTA_TAREAS } from "../../shared/tasks.ts";

// Lo demás (subagentes, servidores MCP, otras extensiones) es «conectando».
const POR_HERRAMIENTA = new Map<string, Actividad>([
    ["read", "explorando"],
    ["grep", "explorando"],
    ["find", "explorando"],
    ["ls", "explorando"],
    ["write", "construyendo"],
    ["edit", "construyendo"],
    ["bash", "ejecutando"],
    [HERRAMIENTA_SEGUNDO_PLANO, "ejecutando"],
    // Planear es pensar.
    [HERRAMIENTA_PLAN, "pensando"],
    [HERRAMIENTA_PREGUNTA, "pensando"],
    [HERRAMIENTA_TAREAS, "pensando"],
]);

export function actividadDe(herramienta: string): Actividad {
    return POR_HERRAMIENTA.get(herramienta) ?? "conectando";
}

// Una lectura dura milisegundos: sin un mínimo, su estado no llegaría a leerse.
export const MINIMO = 900;

// Qué está haciendo el agente en cada momento. `avisar` recibe cada cambio.
export class Seguimiento {
    private readonly avisar: (actividad: Actividad | undefined) => void;
    private visible: Actividad | undefined;
    private readonly enCurso = new Map<string, Actividad>();
    // La herramienta cuya llamada escribe el modelo: en un archivo largo, casi
    // todo el tiempo se va en eso y no en ejecutarla.
    private escribiendo: Actividad | undefined;
    // Una herramienta que empezó mientras se mostraba otra cosa.
    private sinMostrar: Actividad | undefined;
    private espera: ReturnType<typeof setTimeout> | undefined;

    constructor(avisar: (actividad: Actividad | undefined) => void) {
        this.avisar = avisar;
    }

    empezar() {
        this.terminar();
        this.mostrar("pensando");
    }

    terminar() {
        clearTimeout(this.espera);
        this.espera = undefined;
        this.enCurso.clear();
        this.escribiendo = undefined;
        this.sinMostrar = undefined;
        if (this.visible) {
            this.visible = undefined;
            this.avisar(undefined);
        }
    }

    // El modelo piensa o responde.
    responde() {
        this.escribiendo = undefined;
        this.actualizar();
    }

    escribe(herramienta: string) {
        this.escribiendo = actividadDe(herramienta);
        this.anotar(this.escribiendo);
    }

    usa(id: string, herramienta: string) {
        const actividad = actividadDe(herramienta);
        this.enCurso.set(id, actividad);
        this.anotar(actividad);
    }

    acaba(id: string) {
        this.enCurso.delete(id);
        this.escribiendo = undefined;
        this.actualizar();
    }

    private anotar(actividad: Actividad) {
        if (actividad !== this.visible) {
            this.sinMostrar = actividad;
        }
        this.actualizar();
    }

    private actual(): Actividad {
        return [...this.enCurso.values()].at(-1) ?? this.escribiendo ?? "pensando";
    }

    private actualizar() {
        // Sin `visible` el agente no trabaja: es un evento que llegó tarde.
        if (!this.visible || this.espera) {
            return;
        }
        const siguiente = this.sinMostrar ?? this.actual();
        this.sinMostrar = undefined;
        if (siguiente !== this.visible) {
            this.mostrar(siguiente);
        }
    }

    private mostrar(actividad: Actividad) {
        this.visible = actividad;
        this.avisar(actividad);
        this.espera = setTimeout(() => {
            this.espera = undefined;
            this.actualizar();
        }, MINIMO);
    }
}
