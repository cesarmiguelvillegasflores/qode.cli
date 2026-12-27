// A window of the plan: the session of a few hours, the week, the day…
export interface UsageWindow {
    // Duration, like "5h" or "7d"; without it it is called "usage".
    name?: string | undefined;
    percentage: number;
    // When it resets, in milliseconds since 1970.
    resetAt?: number | undefined;
}

/** Plan usage: its windows or, if it has no limit, what was spent. */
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
 * The usage as it is now: a window whose reset has passed starts from zero again, even if the
 * datum at hand is from before.
 */
export function currentUsage(usage: Usage | undefined, now: number): Usage | undefined {
    if (!usage || !("windows" in usage)) return usage;
    return {
        windows: usage.windows.map((v) =>
            v.resetAt !== undefined && v.resetAt <= now ? { ...v, percentage: 0, resetAt: undefined } : v,
        ),
    };
}

/** "5h", "7d" or "90m", according to the minutes the window lasts. */
export function windowName(minutes: number): string {
    if (minutes >= DAY && minutes % DAY === 0) return `${minutes / DAY}d`;
    if (minutes >= HOUR && minutes % HOUR === 0) return `${minutes / HOUR}h`;
    return `${Math.round(minutes)}m`;
}

/**
 * Subscriptions report usage in the headers of each reply. Anthropic (Claude Pro/Max) gives
 * fractions from 0 to 1 and the reset in Unix seconds; ChatGPT (Codex), percentages, the
 * duration and the seconds left.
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

/** Anthropic's GET /api/oauth/usage: percentages from 0 to 100 and ISO dates. */
export function anthropicUsage(reply: unknown): Usage | undefined {
    const data = obj(reply);
    const windowInfo = (settingKey: string, name: string): UsageWindow | undefined => {
        const v = obj(data?.[settingKey]);
        const percentage = num(v?.["utilization"]);
        return percentage === undefined ? undefined : { name, percentage, resetAt: date(v?.["resets_at"]) };
    };
    return withWindows([windowInfo("five_hour", "5h"), windowInfo("seven_day", "7d")]);
}

/** ChatGPT's (Codex) GET /wham/usage: the main window and the weekly one. */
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

// OpenRouter's daily limits reset at midnight UTC.
function nextMidnight(now: number): number {
    const d = new Date(now);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

const PERIODS: Record<string, string> = { daily: "1d", weekly: "7d", monthly: "30d" };

export function isFree(model: { cost: { input: number; output: number } }): boolean {
    return model.cost.input === 0 && model.cost.output === 0;
}

/**
 * OpenRouter's GET /api/v1/key: the key's credit limit if it has one; otherwise, with a free
 * model, the day's free requests; and failing that too, what the key has spent.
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
