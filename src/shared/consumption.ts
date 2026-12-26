import type { SessionEntry } from "@earendil-works/pi-coding-agent";

interface Usage {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    cost?: { total?: number };
}

export interface SessionConsumption {
    cost: number;
    // Tokens enviados, también los que el proveedor leyó o guardó en su caché.
    entry: number;
    output: number;
}

function usageOf(entry: SessionEntry): Usage | undefined {
    switch (entry.type) {
        case "usage":
        case "compaction":
        case "branch_summary":
            return entry.usage;
        case "message":
            return (entry.message as { usage?: Usage }).usage;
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
export function sessionConsumption(entries: readonly SessionEntry[]): SessionConsumption {
    const total = { cost: 0, entry: 0, output: 0 };
    for (const entry of entries) {
        const usage = usageOf(entry);
        total.cost += usage?.cost?.total ?? 0;
        total.entry += (usage?.input ?? 0) + (usage?.cacheRead ?? 0) + (usage?.cacheWrite ?? 0);
        total.output += usage?.output ?? 0;
    }
    return total;
}
