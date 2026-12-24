// Los todos: los pasos del plan que aprobó el usuario y por dónde va el agente.
// La lista es de la extensión `tareas`; `modos` le entrega el plan y `lateral`
// la dibuja. Se hablan por `pi.events`.

export const ESTADOS_TAREA = ["pending", "in_progress", "completed"] as const;
export type EstadoTarea = (typeof ESTADOS_TAREA)[number];

export interface Tarea {
    titulo: string;
    estado: EstadoTarea;
    // Algo que el agente quiso contar del paso.
    nota?: string;
}

// Con ella el modelo marca los pasos; solo existe para él si hay alguno.
export const HERRAMIENTA_TAREAS = "update_todos";

// El usuario acaba de aprobar un plan con estos pasos.
export const EVENTO_PLAN = "qode:plan";
export interface AvisoPlan {
    pasos: string[];
}

// La lista cambió o se recuperó al reanudar; vacía si no hay.
export const EVENTO_TAREAS = "qode:tareas";
export interface AvisoTareas {
    tareas: readonly Tarea[];
}

export function completadas(tareas: readonly Tarea[]) {
    return tareas.filter(({ estado }) => estado === "completed").length;
}

// El paso por el que va: el que está en curso o, si no, el primero pendiente.
// Devuelve -1 si están todos hechos.
export function indiceActual(tareas: readonly Tarea[]) {
    const enCurso = tareas.findIndex(({ estado }) => estado === "in_progress");
    return enCurso >= 0 ? enCurso : tareas.findIndex(({ estado }) => estado === "pending");
}
