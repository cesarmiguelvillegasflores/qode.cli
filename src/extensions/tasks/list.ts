import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { HERRAMIENTA_PLAN } from "../../shared/mode.ts";
import { ESTADOS_TAREA, HERRAMIENTA_TAREAS } from "../../shared/tasks.ts";
import type { EstadoTarea, Tarea } from "../../shared/tasks.ts";

export interface Cambio {
    // Desde 1, como los ve el modelo.
    step: number;
    status: EstadoTarea;
    note?: string;
}

export function crearTareas(pasos: readonly string[]): Tarea[] {
    return pasos
        .map((paso) => paso.trim())
        .filter((titulo) => titulo !== "")
        .map((titulo) => ({ titulo, estado: "pending" }));
}

// Falla sin cambiar nada si un paso no existe: el modelo lee por qué. Sin nota
// nueva se conserva la que tenía.
export function aplicar(
    tareas: readonly Tarea[],
    cambios: readonly Cambio[],
    nuevas: readonly string[],
): Tarea[] {
    const lista = [...tareas.map((tarea) => ({ ...tarea })), ...crearTareas(nuevas)];
    for (const { step, status, note } of cambios) {
        const tarea = lista[step - 1];
        if (!tarea) {
            throw new Error(`There is no step ${step}. The steps are:\n${describir(tareas)}`);
        }
        tarea.estado = status;
        const nota = note?.trim();
        if (nota) {
            tarea.nota = nota;
        }
    }
    return lista;
}

// Como la lee el modelo.
export function describir(tareas: readonly Tarea[]) {
    return tareas
        .map(({ titulo, estado, nota }, i) => `${i + 1}. [${estado}] ${titulo}${nota ? ` (${nota})` : ""}`)
        .join("\n");
}

// La lista tal como quedó en esta rama de la sesión: sale de los resultados
// guardados, así que vale también tras /resume, /fork y /tree.
export function recuperar(rama: readonly SessionEntry[]): Tarea[] {
    for (const entrada of rama.toReversed()) {
        if (entrada.type !== "message" || entrada.message.role !== "toolResult") {
            continue;
        }
        const { toolName, details } = entrada.message;
        const datos = (typeof details === "object" && details !== null ? details : {}) as Record<string, unknown>;
        if (toolName === HERRAMIENTA_TAREAS && Array.isArray(datos["tareas"])) {
            return datos["tareas"].filter(esTarea);
        }
        if (toolName === HERRAMIENTA_PLAN && datos["aprobado"] !== undefined) {
            const pasos = Array.isArray(datos["pasos"]) ? datos["pasos"] : [];
            return crearTareas(pasos.filter((paso) => typeof paso === "string"));
        }
    }
    return [];
}

// El archivo de la sesión puede ser de otra versión de qode o estar editado.
function esTarea(valor: unknown): valor is Tarea {
    if (typeof valor !== "object" || valor === null) {
        return false;
    }
    const { titulo, estado, nota } = valor as Record<string, unknown>;
    return (
        typeof titulo === "string" &&
        ESTADOS_TAREA.some((conocido) => conocido === estado) &&
        (nota === undefined || typeof nota === "string")
    );
}
