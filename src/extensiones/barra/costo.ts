import type { SessionEntry } from "@earendil-works/pi-coding-agent";

interface ConUso {
    usage?: { cost?: { total?: number } };
}

/**
 * Suma lo gastado en toda la sesión, también en ramas abandonadas: las
 * respuestas del modelo, los resultados de herramientas que hicieron sus
 * propias llamadas y las entradas de uso que añaden otras extensiones.
 */
export function costoDeSesion(entradas: readonly SessionEntry[]): number {
    let total = 0;
    for (const entrada of entradas) {
        let uso: ConUso["usage"];
        if (entrada.type === "usage") uso = entrada.usage;
        else if (entrada.type === "message") uso = (entrada.message as ConUso).usage;
        total += uso?.cost?.total ?? 0;
    }
    return total;
}
