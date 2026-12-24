import type { SessionEntry } from "@earendil-works/pi-coding-agent";

interface Uso {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    cost?: { total?: number };
}

export interface ConsumoDeSesion {
    costo: number;
    // Tokens enviados, también los que el proveedor leyó o guardó en su caché.
    entrada: number;
    salida: number;
}

function usoDe(entrada: SessionEntry): Uso | undefined {
    switch (entrada.type) {
        case "usage":
        case "compaction":
        case "branch_summary":
            return entrada.usage;
        case "message":
            return (entrada.message as { usage?: Uso }).usage;
        default:
            return undefined;
    }
}

/**
 * Suma lo gastado en toda la sesión, también en ramas abandonadas, como hace
 * Pi: las respuestas del modelo, los resultados de herramientas que hicieron
 * sus propias llamadas, los resúmenes al compactar o cambiar de rama y las
 * entradas de uso que añaden otras extensiones.
 */
export function consumoDeSesion(entradas: readonly SessionEntry[]): ConsumoDeSesion {
    const total = { costo: 0, entrada: 0, salida: 0 };
    for (const entrada of entradas) {
        const uso = usoDe(entrada);
        total.costo += uso?.cost?.total ?? 0;
        total.entrada += (uso?.input ?? 0) + (uso?.cacheRead ?? 0) + (uso?.cacheWrite ?? 0);
        total.salida += uso?.output ?? 0;
    }
    return total;
}
