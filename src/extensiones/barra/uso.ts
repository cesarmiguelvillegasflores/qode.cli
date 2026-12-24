/** Uso del plan: un porcentaje del límite o, si no hay límite, lo gastado. */
export type Uso = { porcentaje: number } | { gastado: number };

// Suscripciones que informan del uso en cada respuesta. Anthropic (Claude
// Pro/Max) lo da como fracción de 0 a 1; ChatGPT (Codex), como porcentaje.
const FRACCIONES = ["anthropic-ratelimit-unified-5h-utilization", "anthropic-ratelimit-unified-7d-utilization"];
const PORCENTAJES = ["x-codex-primary-used-percent", "x-codex-secondary-used-percent"];

function numero(valor: unknown): number | undefined {
    const n = typeof valor === "string" && valor.trim() !== "" ? Number(valor) : valor;
    return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function objeto(valor: unknown): Record<string, unknown> | undefined {
    return typeof valor === "object" && valor !== null ? (valor as Record<string, unknown>) : undefined;
}

/** Muestra la ventana más usada, que es la que bloqueará primero. */
export function usoDeCabeceras(cabeceras: Record<string, string>): Uso | undefined {
    const normalizadas = new Map(Object.entries(cabeceras).map(([clave, valor]) => [clave.toLowerCase(), valor]));
    const porcentajes = [
        ...FRACCIONES.map((clave) => numero(normalizadas.get(clave))).map((n) => (n === undefined ? n : n * 100)),
        ...PORCENTAJES.map((clave) => numero(normalizadas.get(clave))),
    ].filter((n) => n !== undefined);

    return porcentajes.length ? { porcentaje: Math.max(...porcentajes) } : undefined;
}

export function esGratis(modelo: { cost: { input: number; output: number } }): boolean {
    return modelo.cost.input === 0 && modelo.cost.output === 0;
}

/**
 * Interpreta GET /api/v1/key de OpenRouter: el límite de crédito de la key si
 * tiene uno; si no, con un modelo gratis, las peticiones gratis del día; y si
 * tampoco, lo que lleva gastado la key.
 */
export function usoDeOpenRouter(respuesta: unknown, modeloGratis: boolean): Uso | undefined {
    const datos = objeto(objeto(respuesta)?.["data"]);
    if (!datos) return undefined;

    const limite = numero(datos["limit"]);
    const restante = numero(datos["limit_remaining"]);
    if (limite !== undefined && limite > 0 && restante !== undefined) {
        return { porcentaje: ((limite - restante) / limite) * 100 };
    }

    const gratis = objeto(datos["free_model_daily_requests"]);
    const limiteGratis = numero(gratis?.["limit"]);
    const usadasGratis = numero(gratis?.["used"]);
    if (modeloGratis && limiteGratis !== undefined && limiteGratis > 0 && usadasGratis !== undefined) {
        return { porcentaje: (usadasGratis / limiteGratis) * 100 };
    }

    const gastado = numero(datos["usage"]);
    return gastado === undefined ? undefined : { gastado };
}
