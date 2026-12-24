// Una ventana del plan: la sesión de unas horas, la semana, el día…
export interface Ventana {
    // Duración, como «5h» o «7d»; sin ella se llama «uso».
    nombre?: string | undefined;
    porcentaje: number;
    // Cuándo se reinicia, en milisegundos desde 1970.
    reinicio?: number | undefined;
}

/** Uso del plan: sus ventanas o, si no tiene límite, lo gastado. */
export type Uso = { ventanas: Ventana[] } | { gastado: number };

const HORA = 60;
const DIA = 24 * HORA;

function numero(valor: unknown): number | undefined {
    const n = typeof valor === "string" && valor.trim() !== "" ? Number(valor) : valor;
    return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function objeto(valor: unknown): Record<string, unknown> | undefined {
    return typeof valor === "object" && valor !== null ? (valor as Record<string, unknown>) : undefined;
}

function fecha(valor: unknown): number | undefined {
    if (typeof valor !== "string") return undefined;
    const ms = Date.parse(valor);
    return Number.isNaN(ms) ? undefined : ms;
}

function conVentanas(ventanas: (Ventana | undefined)[]): Uso | undefined {
    const validas = ventanas.filter((v) => v !== undefined);
    return validas.length ? { ventanas: validas } : undefined;
}

/**
 * El uso tal como está ahora: una ventana cuyo reinicio ya pasó vuelve a
 * empezar de cero, aunque el dato que se tiene sea de antes.
 */
export function usoVigente(uso: Uso | undefined, ahora: number): Uso | undefined {
    if (!uso || !("ventanas" in uso)) return uso;
    return {
        ventanas: uso.ventanas.map((v) =>
            v.reinicio !== undefined && v.reinicio <= ahora ? { ...v, porcentaje: 0, reinicio: undefined } : v,
        ),
    };
}

/** «5h», «7d» o «90m», según los minutos que dura la ventana. */
export function nombreDeVentana(minutos: number): string {
    if (minutos >= DIA && minutos % DIA === 0) return `${minutos / DIA}d`;
    if (minutos >= HORA && minutos % HORA === 0) return `${minutos / HORA}h`;
    return `${Math.round(minutos)}m`;
}

/**
 * Las suscripciones informan del uso en las cabeceras de cada respuesta.
 * Anthropic (Claude Pro/Max) da fracciones de 0 a 1 y el reinicio en segundos
 * Unix; ChatGPT (Codex), porcentajes, la duración y los segundos que faltan.
 */
export function usoDeCabeceras(cabeceras: Record<string, string>, ahora: number): Uso | undefined {
    const h = new Map(Object.entries(cabeceras).map(([clave, valor]) => [clave.toLowerCase(), valor]));

    const anthropic = (nombre: string): Ventana | undefined => {
        const fraccion = numero(h.get(`anthropic-ratelimit-unified-${nombre}-utilization`));
        const reinicio = numero(h.get(`anthropic-ratelimit-unified-${nombre}-reset`));
        return fraccion === undefined
            ? undefined
            : { nombre, porcentaje: fraccion * 100, reinicio: reinicio === undefined ? undefined : reinicio * 1000 };
    };
    const codex = (cual: "primary" | "secondary"): Ventana | undefined => {
        const porcentaje = numero(h.get(`x-codex-${cual}-used-percent`));
        const minutos = numero(h.get(`x-codex-${cual}-window-minutes`));
        const faltan = numero(h.get(`x-codex-${cual}-reset-after-seconds`));
        return porcentaje === undefined
            ? undefined
            : {
                  nombre: minutos ? nombreDeVentana(minutos) : undefined,
                  porcentaje,
                  reinicio: faltan === undefined ? undefined : ahora + faltan * 1000,
              };
    };

    return conVentanas([anthropic("5h"), anthropic("7d"), codex("primary"), codex("secondary")]);
}

/** GET /api/oauth/usage de Anthropic: porcentajes de 0 a 100 y fechas ISO. */
export function usoDeAnthropic(respuesta: unknown): Uso | undefined {
    const datos = objeto(respuesta);
    const ventana = (clave: string, nombre: string): Ventana | undefined => {
        const v = objeto(datos?.[clave]);
        const porcentaje = numero(v?.["utilization"]);
        return porcentaje === undefined ? undefined : { nombre, porcentaje, reinicio: fecha(v?.["resets_at"]) };
    };
    return conVentanas([ventana("five_hour", "5h"), ventana("seven_day", "7d")]);
}

/** GET /wham/usage de ChatGPT (Codex): la ventana principal y la semanal. */
export function usoDeCodex(respuesta: unknown, ahora: number): Uso | undefined {
    const limites = objeto(objeto(respuesta)?.["rate_limit"]);
    const ventana = (clave: string): Ventana | undefined => {
        const v = objeto(limites?.[clave]);
        const porcentaje = numero(v?.["used_percent"]);
        if (porcentaje === undefined) return undefined;
        const segundos = numero(v?.["limit_window_seconds"]);
        const faltan = numero(v?.["reset_after_seconds"]);
        const en = numero(v?.["reset_at"]);
        return {
            nombre: segundos ? nombreDeVentana(segundos / 60) : undefined,
            porcentaje,
            reinicio: faltan !== undefined ? ahora + faltan * 1000 : en !== undefined ? en * 1000 : undefined,
        };
    };
    return conVentanas([ventana("primary_window"), ventana("secondary_window")]);
}

// Los límites diarios de OpenRouter se reinician a medianoche UTC.
function proximaMedianoche(ahora: number): number {
    const d = new Date(ahora);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

const PERIODOS: Record<string, string> = { daily: "1d", weekly: "7d", monthly: "30d" };

export function esGratis(modelo: { cost: { input: number; output: number } }): boolean {
    return modelo.cost.input === 0 && modelo.cost.output === 0;
}

/**
 * GET /api/v1/key de OpenRouter: el límite de crédito de la key si tiene uno;
 * si no, con un modelo gratis, las peticiones gratis del día; y si tampoco,
 * lo que lleva gastado la key.
 */
export function usoDeOpenRouter(respuesta: unknown, modeloGratis: boolean, ahora: number): Uso | undefined {
    const datos = objeto(objeto(respuesta)?.["data"]);
    if (!datos) return undefined;

    const limite = numero(datos["limit"]);
    const restante = numero(datos["limit_remaining"]);
    if (limite !== undefined && limite > 0 && restante !== undefined) {
        const periodo = typeof datos["limit_reset"] === "string" ? PERIODOS[datos["limit_reset"]] : undefined;
        return {
            ventanas: [
                {
                    nombre: periodo,
                    porcentaje: ((limite - restante) / limite) * 100,
                    reinicio: periodo === "1d" ? proximaMedianoche(ahora) : undefined,
                },
            ],
        };
    }

    const gratis = objeto(datos["free_model_daily_requests"]);
    const limiteGratis = numero(gratis?.["limit"]);
    const usadas = numero(gratis?.["used"]);
    if (modeloGratis && limiteGratis !== undefined && limiteGratis > 0 && usadas !== undefined) {
        return {
            ventanas: [{ nombre: "1d", porcentaje: (usadas / limiteGratis) * 100, reinicio: proximaMedianoche(ahora) }],
        };
    }

    const gastado = numero(datos["usage"]);
    return gastado === undefined ? undefined : { gastado };
}
