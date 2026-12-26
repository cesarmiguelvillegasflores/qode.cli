// Una ventana del plan: la sesión de unas horas, la semana, el día…
export interface UsageWindow {
    // Duración, como «5h» o «7d»; sin ella se llama «uso».
    name?: string | undefined;
    percentage: number;
    // Cuándo se reinicia, en milisegundos desde 1970.
    resetAt?: number | undefined;
}

/** Uso del plan: sus ventanas o, si no tiene límite, lo gastado. */
export type Usage = { windows: UsageWindow[] } | { spent: number };

const HOUR = 60;
const DAY = 24 * HOUR;

function num(value: unknown): number | undefined {
    const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function obj(value: unknown): Record<string, unknown> | undefined {
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
}

function date(value: unknown): number | undefined {
    if (typeof value !== "string") return undefined;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? undefined : ms;
}

function withWindows(windows: (UsageWindow | undefined)[]): Usage | undefined {
    const validOnes = windows.filter((v) => v !== undefined);
    return validOnes.length ? { windows: validOnes } : undefined;
}

/**
 * El uso tal como está ahora: una ventana cuyo reinicio ya pasó vuelve a
 * empezar de cero, aunque el dato que se tiene sea de antes.
 */
export function currentUsage(usage: Usage | undefined, now: number): Usage | undefined {
    if (!usage || !("windows" in usage)) return usage;
    return {
        windows: usage.windows.map((v) =>
            v.resetAt !== undefined && v.resetAt <= now ? { ...v, percentage: 0, resetAt: undefined } : v,
        ),
    };
}

/** «5h», «7d» o «90m», según los minutos que dura la ventana. */
export function windowName(minutes: number): string {
    if (minutes >= DAY && minutes % DAY === 0) return `${minutes / DAY}d`;
    if (minutes >= HOUR && minutes % HOUR === 0) return `${minutes / HOUR}h`;
    return `${Math.round(minutes)}m`;
}

/**
 * Las suscripciones informan del uso en las cabeceras de cada respuesta.
 * Anthropic (Claude Pro/Max) da fracciones de 0 a 1 y el reinicio en segundos
 * Unix; ChatGPT (Codex), porcentajes, la duración y los segundos que faltan.
 */
export function headerUsage(headers: Record<string, string>, now: number): Usage | undefined {
    const h = new Map(Object.entries(headers).map(([settingKey, value]) => [settingKey.toLowerCase(), value]));

    const anthropic = (name: string): UsageWindow | undefined => {
        const fraction = num(h.get(`anthropic-ratelimit-unified-${name}-utilization`));
        const resetAt = num(h.get(`anthropic-ratelimit-unified-${name}-reset`));
        return fraction === undefined
            ? undefined
            : { name, percentage: fraction * 100, resetAt: resetAt === undefined ? undefined : resetAt * 1000 };
    };
    const codex = (which: "primary" | "secondary"): UsageWindow | undefined => {
        const percentage = num(h.get(`x-codex-${which}-used-percent`));
        const minutes = num(h.get(`x-codex-${which}-window-minutes`));
        const remainingMissing = num(h.get(`x-codex-${which}-reset-after-seconds`));
        return percentage === undefined
            ? undefined
            : {
                  name: minutes ? windowName(minutes) : undefined,
                  percentage,
                  resetAt: remainingMissing === undefined ? undefined : now + remainingMissing * 1000,
              };
    };

    return withWindows([anthropic("5h"), anthropic("7d"), codex("primary"), codex("secondary")]);
}

/** GET /api/oauth/usage de Anthropic: porcentajes de 0 a 100 y fechas ISO. */
export function anthropicUsage(reply: unknown): Usage | undefined {
    const data = obj(reply);
    const windowInfo = (settingKey: string, name: string): UsageWindow | undefined => {
        const v = obj(data?.[settingKey]);
        const percentage = num(v?.["utilization"]);
        return percentage === undefined ? undefined : { name, percentage, resetAt: date(v?.["resets_at"]) };
    };
    return withWindows([windowInfo("five_hour", "5h"), windowInfo("seven_day", "7d")]);
}

/** GET /wham/usage de ChatGPT (Codex): la ventana principal y la semanal. */
export function codexUsage(reply: unknown, now: number): Usage | undefined {
    const limits = obj(obj(reply)?.["rate_limit"]);
    const windowInfo = (settingKey: string): UsageWindow | undefined => {
        const v = obj(limits?.[settingKey]);
        const percentage = num(v?.["used_percent"]);
        if (percentage === undefined) return undefined;
        const seconds = num(v?.["limit_window_seconds"]);
        const remainingMissing = num(v?.["reset_after_seconds"]);
        const en = num(v?.["reset_at"]);
        return {
            name: seconds ? windowName(seconds / 60) : undefined,
            percentage,
            resetAt: remainingMissing !== undefined ? now + remainingMissing * 1000 : en !== undefined ? en * 1000 : undefined,
        };
    };
    return withWindows([windowInfo("primary_window"), windowInfo("secondary_window")]);
}

// Los límites diarios de OpenRouter se reinician a medianoche UTC.
function nextMidnight(now: number): number {
    const d = new Date(now);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

const PERIODS: Record<string, string> = { daily: "1d", weekly: "7d", monthly: "30d" };

export function isFree(model: { cost: { input: number; output: number } }): boolean {
    return model.cost.input === 0 && model.cost.output === 0;
}

/**
 * GET /api/v1/key de OpenRouter: el límite de crédito de la key si tiene uno;
 * si no, con un modelo gratis, las peticiones gratis del día; y si tampoco,
 * lo que lleva gastado la key.
 */
export function openRouterUsage(reply: unknown, freeModel: boolean, now: number): Usage | undefined {
    const data = obj(obj(reply)?.["data"]);
    if (!data) return undefined;

    const limit = num(data["limit"]);
    const remainingAmount = num(data["limit_remaining"]);
    if (limit !== undefined && limit > 0 && remainingAmount !== undefined) {
        const period = typeof data["limit_reset"] === "string" ? PERIODS[data["limit_reset"]] : undefined;
        return {
            windows: [
                {
                    name: period,
                    percentage: ((limit - remainingAmount) / limit) * 100,
                    resetAt: period === "1d" ? nextMidnight(now) : undefined,
                },
            ],
        };
    }

    const free = obj(data["free_model_daily_requests"]);
    const freeLimit = num(free?.["limit"]);
    const usedOnes = num(free?.["used"]);
    if (freeModel && freeLimit !== undefined && freeLimit > 0 && usedOnes !== undefined) {
        return {
            windows: [{ name: "1d", percentage: (usedOnes / freeLimit) * 100, resetAt: nextMidnight(now) }],
        };
    }

    const spent = num(data["usage"]);
    return spent === undefined ? undefined : { spent };
}
